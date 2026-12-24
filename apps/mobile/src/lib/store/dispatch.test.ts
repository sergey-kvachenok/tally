import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import {
  columnNamesOf,
  NO_CATALOG_EDITS,
  TABLE_NAME,
  userSettingsSchema,
} from '@tally/shared/model';
import { makeCatalog, SQUAT, TEST_ID, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from '../db/catalog-store';
import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { countingDb } from '../db/testing/counting-db';
import { OUTBOX_TABLE } from '../db/schema/local';
import { SYNC_META_TABLE } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { DISPATCH_FAILURE } from './dispatch-types';
import { createHarness, openSettingsDb, settingsInput } from './testing/harness';

const restTimerOff = settingsInput({ restTimerEnabled: false });
const REST_TIMER_COLUMN = columnNamesOf(userSettingsSchema).restTimerEnabled;

describe('dispatch', () => {
  it('applies locally, projects into the store and enqueues', () => {
    const h = createHarness();
    expect(h.dispatch(restTimerOff).ok).toBe(true);
    const settings = h.store.getState().settings;
    expect(settings?.restTimerEnabled).toBe(false);
    expect(createSqliteReadModel(h.db, TEST_ID.User).getSettings(TEST_ID.User)).toEqual(settings);
    expect(countPending(h.db)).toBe(1);
    expect(h.store.getState().sync.pending).toBe(1);
  });

  it('builds the envelope: a dispatch-made id, clock time, device and source', () => {
    const h = createHarness();
    const result = h.dispatch(restTimerOff);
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
    h.dispatch(restTimerOff);
    expect(h.toasts.getState().current).toMatchObject({
      kind: 'undo',
      message: { key: MESSAGE_KEY.ToastUpdateSettings },
      inverses: [{ kind: COMMAND_KIND.UpdateSettings, payload: { restTimerEnabled: true } }],
    });
  });

  it('says what the gesture gives instead, and nothing when there is no "Undo"', () => {
    const h = createHarness();
    const message = { key: MESSAGE_KEY.ToastGestureFailed };
    h.dispatch(restTimerOff, { undoable: false, message });
    expect(h.toasts.getState().current).toBeNull();
    h.dispatch(settingsInput({ restTimerEnabled: true }), { message });
    expect(h.toasts.getState().current).toMatchObject({ kind: 'undo', message });
  });

  it('undoes through the inverse without a second toast', () => {
    const h = createHarness();
    h.dispatch(restTimerOff);
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('expected an undo toast');
    h.toasts.setState({ current: null });
    const [inverse] = toast.inverses;
    if (inverse === undefined) throw new Error('expected one inverse');
    const undo = h.dispatch({ ...inverse, source: COMMAND_SOURCE.Ui }, { undoable: false });
    expect(undo.ok).toBe(true);
    expect(h.store.getState().settings?.restTimerEnabled).toBe(true);
    expect(h.toasts.getState().current).toBeNull();
    expect(countPending(h.db)).toBe(2);
  });

  it('returns a refusal, writes nothing and enqueues nothing', () => {
    const h = createHarness(openMigratedNodeDb());
    expect(h.dispatch(restTimerOff)).toEqual({
      ok: false,
      reason: DISPATCH_FAILURE.Refused,
      refusal: REFUSAL_REASON.SettingsNotFound,
    });
    expect(countPending(h.db)).toBe(0);
    expect(h.toasts.getState().current).toBeNull();
  });

  it('a command that changes nothing succeeds, and is not queued, counted, sent or shown', () => {
    const h = createHarness();
    storeShippedCatalog(h.db, makeCatalog(1, SQUAT));
    let told = 0;
    h.hook.onEnqueued = () => {
      told += 1;
    };
    const untouched = h.dispatch({
      kind: COMMAND_KIND.SaveCatalogExercise,
      source: COMMAND_SOURCE.Ui,
      payload: { ...NO_CATALOG_EDITS, id: TEST_ID.ExerciseEdits, exerciseSlug: 'squat', sets: [] },
    });
    expect(untouched).toMatchObject({ ok: true, inverse: null });
    expect(countPending(h.db)).toBe(0);
    expect(h.store.getState().sync.pending).toBe(0);
    expect(h.toasts.getState().current).toBeNull();
    expect(told).toBe(0);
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
    h.dispatch(restTimerOff);
    expect(db.byOp()).toEqual({
      // describe and apply share one read (readThrough), the writer merges over one read,
      // the point update reads the row back once
      [`select ${TABLE_NAME.UserSettings}`]: 3,
      [`insert ${TABLE_NAME.UserSettings}`]: 1,
      // the last clientTs is read, then kept with the dispatch sequence number and the command
      [`select ${SYNC_META_TABLE}`]: 1,
      [`insert ${SYNC_META_TABLE}`]: 2,
      [`insert ${OUTBOX_TABLE}`]: 1,
      // the command's transaction and the writer's nested one
      savepoint: 2,
      release: 2,
    });
  });

  it('never throws: a failing local apply writes nothing, answers and reports once', () => {
    const h = createHarness();
    h.db.exec(`DROP TABLE ${OUTBOX_TABLE}`);
    const result = h.dispatch(restTimerOff);
    expect(result).toMatchObject({ ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed });
    expect(h.db.all(`SELECT ${REST_TIMER_COLUMN} FROM ${TABLE_NAME.UserSettings}`)).toEqual([
      { [REST_TIMER_COLUMN]: 1 },
    ]);
    expect(h.reported).toEqual(['local_apply']);
  });

  it('tells the sync of each queued command, and of none that was refused', () => {
    const h = createHarness();
    const pendingWhenTold: number[] = [];
    h.hook.onEnqueued = () => {
      pendingWhenTold.push(countPending(h.db));
    };
    h.dispatch(restTimerOff);
    h.dispatch(settingsInput({ defaultRestSec: -1 }));
    h.dispatch(settingsInput({ theme: 'night' }));
    expect(pendingWhenTold).toEqual([1, 2]);
  });

  it('a sync that cannot be told is reported once; the command stays applied and shown', () => {
    const h = createHarness();
    h.hook.onEnqueued = () => {
      throw new Error('no timer');
    };
    expect(h.dispatch(restTimerOff).ok).toBe(true);
    expect(countPending(h.db)).toBe(1);
    expect(h.store.getState().sync.pending).toBe(1);
    expect(h.toasts.getState().current).not.toBeNull();
    expect(h.reported).toEqual(['sync_wake']);
  });

  it('a toast that throws after the apply is reported; the command stays applied', () => {
    const h = createHarness();
    h.toasts.setState = () => {
      throw new Error('toast host gone');
    };
    expect(h.dispatch(restTimerOff).ok).toBe(true);
    expect(countPending(h.db)).toBe(1);
    expect(h.reported).toEqual(['local_apply']);
  });
});
