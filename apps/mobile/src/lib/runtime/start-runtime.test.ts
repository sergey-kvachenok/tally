import { TABLE_NAME } from '@tally/shared/model';
import { describe, expect, it, vi } from 'vitest';

import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { settingsInput } from '../store/testing/harness';

// The first launch through the production start (start-runtime.ts), offline: the phone's
// language reaches the first settings row (requirements 8 «Язык»: a language outside the list
// starts in English). The device's modules are replaced.

const device = vi.hoisted((): { language: string; db: unknown } => ({ language: '', db: null }));
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: device.language }] }));
vi.mock('expo-network', () => ({
  getNetworkStateAsync: () => Promise.resolve({ isConnected: false }),
  addNetworkStateListener: () => ({ remove: () => undefined }),
}));
vi.mock('react-native', () => ({
  AppState: { currentState: 'background', addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('../db/open-local-db', () => ({ openLocalDb: () => device.db }));
vi.mock('../store/new-uuid', () => ({ newUuid: () => crypto.randomUUID() }));
vi.mock('../sync/supabase-client', () => ({ getSupabase: () => ({}) }));

/**
 * A process of the app on a phone in `language`, not started yet: modules of its own, which
 * have read the language, as they do when the app is loaded.
 */
const loadApp = async (language: string) => {
  vi.resetModules();
  device.language = language;
  const { startRuntimeOnce } = await import('./start-runtime');
  const { dispatchCommand } = await import('../store/dispatcher-registry');
  const { appStore } = await import('../store/app-store');
  return {
    launch: async (db: LocalDb) => {
      device.db = db;
      const result = await startRuntimeOnce();
      if (!result.ok) throw new Error(result.detail);
      return result.stop;
    },
    dispatch: dispatchCommand,
    shown: () => appStore.getState().settings?.locale,
    isOnline: () => appStore.getState().sync.isOnline,
  };
};

// Loading takes nearly all the time of a launch, so it is done here, outside every test's time
// limit. Each test has its own processes and its own database: nothing passes between them.
const german = await loadApp('de');
const polish = await loadApp('pl');
const beforeChoice = await loadApp('de');
const afterChoice = await loadApp('pl');

const storedLocales = (db: LocalDb) => db.all(`SELECT locale FROM ${TABLE_NAME.UserSettings}`);
const seed = (db: LocalDb): unknown =>
  JSON.parse(readSyncMeta(db, SYNC_META_KEY.FirstSettingsRow) ?? 'null');

describe('the first launch of the app', () => {
  it.each([
    ['de', german, 'en'],
    ['pl', polish, 'pl'],
  ])('on a phone in «%s» stores its language or English, also in the seed', async (...c) => {
    const [, app, locale] = c;
    const db = openMigratedNodeDb();
    const stop = await app.launch(db);
    expect(storedLocales(db)).toEqual([{ locale }]);
    expect(seed(db)).toMatchObject({ locale });
    expect(app.shown()).toBe(locale);
    await vi.waitFor(() => {
      expect(app.isOnline()).toBe(false);
    });
    stop();
  });

  it('is the only one that asks the phone: a chosen language survives a new launch', async () => {
    const db = openMigratedNodeDb();
    const stopFirst = await beforeChoice.launch(db);
    expect(beforeChoice.dispatch(settingsInput({ locale: 'ru' })).ok).toBe(true);
    stopFirst();
    const stopSecond = await afterChoice.launch(db);
    expect(afterChoice.shown()).toBe('ru');
    expect(storedLocales(db)).toEqual([{ locale: 'ru' }]);
    expect(seed(db)).toMatchObject({ locale: 'en' });
    stopSecond();
  });
});
