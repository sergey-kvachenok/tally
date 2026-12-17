import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { TEST_ID, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { countingDb } from '../db/testing/counting-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { DISPATCH_FAILURE } from './dispatch-types';
import { createHarness, openSettingsDb, settingsInput } from './testing/harness';

const soundOff = settingsInput({ soundEnabled: false });

describe('dispatch', () => {
  it('applies locally, projects into the store and enqueues', () => {
    const h = createHarness();
    expect(h.dispatch(soundOff).ok).toBe(true);
    const settings = h.store.getState().settings;
    expect(settings?.soundEnabled).toBe(false);
    expect(createSqliteReadModel(h.db, TEST_ID.User).getSettings(TEST_ID.User)).toEqual(settings);
    expect(countPending(h.db)).toBe(1);
    expect(h.store.getState().sync.pending).toBe(1);
    expect(h.triggers()).toBe(1);
  });

  it('stores the rows the local apply wrote with the outbox row', () => {
    const h = createHarness();
    h.dispatch(soundOff);
    const [row] = h.db.all('select touched from outbox');
    expect(JSON.parse(String(row?.touched))).toEqual([
      { table: 'user_settings', id: TEST_ID.User },
    ]);
  });

  it('builds the envelope: a dispatch-made id, clock time, device and source', () => {
    const h = createHarness();
    const result = h.dispatch(soundOff);
    if (!result.ok) throw new Error('expected applied');
    expect(result.command).toMatchObject({
      commandId: expect.any(String) as string,
      deviceId: TEST_ID.Device,
      source: COMMAND_SOURCE.Ui,
    });
    expect(result.command.clientTs).toBe(testIsoAt(1));
  });

  it('posts an "Undo" toast described before apply, carrying the inverse', () => {
    const h = createHarness();
    h.dispatch(soundOff);
    expect(h.toasts.getState().current).toMatchObject({
      kind: 'undo',
      message: { key: MESSAGE_KEY.ToastUpdateSettings },
      inverses: [{ kind: COMMAND_KIND.UpdateSettings, payload: { soundEnabled: true } }],
    });
  });

  it('undoes through the inverse without a second toast', () => {
    const h = createHarness();
    h.dispatch(soundOff);
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('expected an undo toast');
    h.toasts.setState({ current: null });
    const [inverse] = toast.inverses;
    if (inverse === undefined) throw new Error('expected one inverse');
    const undo = h.dispatch({ ...inverse, source: COMMAND_SOURCE.Ui }, { undoable: false });
    expect(undo.ok).toBe(true);
    expect(h.store.getState().settings?.soundEnabled).toBe(true);
    expect(h.toasts.getState().current).toBeNull();
    expect(countPending(h.db)).toBe(2);
  });

  it('returns a refusal, writes nothing and enqueues nothing', () => {
    const h = createHarness(openMigratedNodeDb());
    expect(h.dispatch(soundOff)).toEqual({
      ok: false,
      reason: DISPATCH_FAILURE.Refused,
      refusal: 'settings_not_found',
    });
    expect(countPending(h.db)).toBe(0);
    expect(h.toasts.getState().current).toBeNull();
    expect(h.triggers()).toBe(0);
  });

  it('refuses an invalid payload with issues, never throwing', () => {
    const h = createHarness();
    const result = h.dispatch(settingsInput({ defaultRestSec: -1 }));
    if (result.ok || result.reason !== DISPATCH_FAILURE.Invalid) {
      throw new Error('expected invalid');
    }
    expect(result.issues.map((i) => i.path)).toContain('payload.defaultRestSec');
    expect(countPending(h.db)).toBe(0);
  });

  it('runs a fixed set of statements per command (the query-count rig)', () => {
    const db = countingDb(openSettingsDb());
    const h = createHarness(db);
    h.dispatch(settingsInput({ theme: 'night' }));
    db.reset();
    h.dispatch(soundOff);
    expect(db.byOp()).toEqual({
      // describe and apply share one read (readThrough), the writer merges over one read,
      // the point update reads the row back once
      'select user_settings': 3,
      'insert user_settings': 1,
      'insert outbox': 1,
      // the command's transaction and the writer's nested one
      savepoint: 2,
      release: 2,
    });
  });

  it('never throws: a failing local apply writes nothing, answers and reports once', () => {
    const h = createHarness();
    h.db.exec('DROP TABLE outbox');
    const result = h.dispatch(soundOff);
    expect(result).toMatchObject({ ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed });
    expect(h.db.all('select sound_enabled from user_settings')).toEqual([{ sound_enabled: 1 }]);
    expect(h.reported).toEqual(['local_apply']);
    expect(h.triggers()).toBe(0);
  });

  it('a toast that throws after the apply is reported; the command stays applied', () => {
    const h = createHarness();
    h.toasts.setState = () => {
      throw new Error('toast host gone');
    };
    expect(h.dispatch(soundOff).ok).toBe(true);
    expect(countPending(h.db)).toBe(1);
    expect(h.reported).toEqual(['local_apply']);
    expect(h.triggers()).toBe(1);
  });
});
