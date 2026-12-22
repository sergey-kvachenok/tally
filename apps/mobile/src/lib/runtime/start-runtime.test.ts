import { TABLE_NAME } from '@tally/shared/model';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { settingsInput } from '../store/testing/harness';

// The first launch through the production start (start-runtime.ts), offline: the phone's
// language reaches the first settings row (requirements 8 «Язык»: a language outside the list
// starts in English). The device's modules are replaced; each launch is a new process.

const phone = vi.hoisted((): { language: string; db: unknown } => ({ language: 'de', db: null }));
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: phone.language }] }));
vi.mock('react-native', () => ({
  AppState: { currentState: 'background', addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('../db/open-local-db', () => ({ openLocalDb: () => phone.db }));
vi.mock('../store/new-uuid', () => ({ newUuid: () => crypto.randomUUID() }));
vi.mock('../sync/supabase-client', () => ({ getSupabase: () => ({}) }));

const launch = async () => {
  vi.resetModules();
  const { startRuntimeOnce } = await import('./start-runtime');
  const { dispatchCommand } = await import('../store/dispatcher-registry');
  const { appStore } = await import('../store/app-store');
  const result = await startRuntimeOnce();
  if (!result.ok) throw new Error(result.detail);
  return {
    dispatch: dispatchCommand,
    shown: () => appStore.getState().settings?.locale,
    ...result,
  };
};

let db: LocalDb;
beforeEach(() => {
  db = openMigratedNodeDb();
  phone.db = db;
});
const storedLocales = () => db.all(`SELECT locale FROM ${TABLE_NAME.UserSettings}`);
const seed = (): unknown => JSON.parse(readSyncMeta(db, SYNC_META_KEY.FirstSettingsRow) ?? 'null');

describe('the first launch of the app', () => {
  it.each([
    ['de', 'en'],
    ['pl', 'pl'],
  ])(
    'on a phone in «%s» stores «%s» in the settings and in the registration’s seed',
    async (...c) => {
      const [language, locale] = c;
      phone.language = language;
      const app = await launch();
      expect(storedLocales()).toEqual([{ locale }]);
      expect(seed()).toMatchObject({ locale });
      expect(app.shown()).toBe(locale);
      app.stop();
    },
  );

  it('is the only one that asks the phone: a chosen language survives a new launch', async () => {
    phone.language = 'de';
    const first = await launch();
    expect(first.dispatch(settingsInput({ locale: 'ru' })).ok).toBe(true);
    first.stop();
    phone.language = 'pl';
    const second = await launch();
    expect(second.shown()).toBe('ru');
    expect(storedLocales()).toEqual([{ locale: 'ru' }]);
    expect(seed()).toMatchObject({ locale: 'en' });
    second.stop();
  });
});
