import { COMMAND_KIND, REFUSAL_REASON } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import {
  columnNamesOf,
  NO_CATALOG_EDITS,
  TABLE_NAME,
  userSettingsSchema,
} from '@tally/shared/model';
import { makeCatalog, SQUAT, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from '../db/catalog-store';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { countingDb } from '../db/testing/counting-db';
import { failingDb } from '../db/testing/failing-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { DISPATCH_FAILURE } from './dispatch-types';
import { createHarness, openSettingsDb, settingsInput } from './testing/harness';
import { TOAST_KIND } from './toast-store';

const restTimerOff = settingsInput({ restTimerEnabled: false });
const REST_TIMER_COLUMN = columnNamesOf(userSettingsSchema).restTimerEnabled;

describe('dispatch', () => {
  it('writes the rows and projects them into the store', () => {
    const h = createHarness();
    expect(h.dispatch(restTimerOff).ok).toBe(true);
    const settings = h.store.getState().settings;
    expect(settings?.restTimerEnabled).toBe(false);
    expect(createSqliteReadModel(h.db, TEST_ID.User).getSettings(TEST_ID.User)).toEqual(settings);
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
    const undo = h.dispatch(inverse, { undoable: false });
    expect(undo.ok).toBe(true);
    expect(h.store.getState().settings?.restTimerEnabled).toBe(true);
    expect(h.toasts.getState().current).toBeNull();
  });

  it('returns a refusal and writes nothing', () => {
    const h = createHarness(openMigratedNodeDb());
    const before = snapshotLocalDb(h.db);
    expect(h.dispatch(restTimerOff)).toEqual({
      ok: false,
      reason: DISPATCH_FAILURE.Refused,
      refusal: REFUSAL_REASON.SettingsNotFound,
    });
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(h.toasts.getState().current).toBeNull();
  });

  it('a command that changes nothing succeeds, writes nothing and shows nothing', () => {
    const h = createHarness();
    storeShippedCatalog(h.db, makeCatalog(1, SQUAT));
    const before = snapshotLocalDb(h.db);
    const untouched = h.dispatch({
      kind: COMMAND_KIND.SaveCatalogExercise,
      payload: { ...NO_CATALOG_EDITS, id: TEST_ID.ExerciseEdits, exerciseSlug: 'squat', sets: [] },
    });
    expect(untouched).toMatchObject({ ok: true, inverse: null });
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(h.toasts.getState().current).toBeNull();
  });

  it('refuses an invalid payload with issues, never throwing', () => {
    const h = createHarness();
    const before = snapshotLocalDb(h.db);
    const result = h.dispatch(settingsInput({ defaultRestSec: -1 }));
    if (result.ok || result.reason !== DISPATCH_FAILURE.Invalid) {
      throw new Error('expected invalid');
    }
    expect(result.issues.map((i) => i.path)).toContain('payload.defaultRestSec');
    expect(snapshotLocalDb(h.db)).toEqual(before);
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
      savepoint: 1,
      release: 1,
    });
  });

  it('never throws: a failing local apply writes nothing, answers and reports once', () => {
    const db = failingDb(openSettingsDb());
    const h = createHarness(db);
    db.failOnce(`INSERT INTO ${TABLE_NAME.UserSettings}`);
    const result = h.dispatch(restTimerOff);
    expect(result).toMatchObject({ ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed });
    expect(h.db.all(`SELECT ${REST_TIMER_COLUMN} FROM ${TABLE_NAME.UserSettings}`)).toEqual([
      { [REST_TIMER_COLUMN]: 1 },
    ]);
    expect(h.reported).toEqual(['local_apply']);
  });

  it('a toast that throws after the apply is reported; the command stays applied', () => {
    const h = createHarness();
    h.toasts.setState = () => {
      throw new Error('toast host gone');
    };
    expect(h.dispatch(restTimerOff).ok).toBe(true);
    expect(h.store.getState().settings?.restTimerEnabled).toBe(false);
    expect(h.db.all(`SELECT ${REST_TIMER_COLUMN} FROM ${TABLE_NAME.UserSettings}`)).toEqual([
      { [REST_TIMER_COLUMN]: 0 },
    ]);
    expect(h.reported).toEqual(['local_apply']);
  });

  describe('a store that could not follow what was written', () => {
    const failing = (times: number) => {
      const h = createHarness();
      const { setState } = h.store;
      let left = times;
      h.store.setState = (next: Parameters<typeof setState>[0]) => {
        if (left > 0) {
          left -= 1;
          throw new Error('not projected');
        }
        setState(next);
      };
      return h;
    };
    const theme = (h: ReturnType<typeof failing>) => h.store.getState().settings?.theme;

    it('is read whole at once, and the command has its "Undo"', () => {
      const h = failing(1);
      expect(h.dispatch(settingsInput({ theme: 'night' })).ok).toBe(true);
      expect(theme(h)).toBe('night');
      expect(h.toasts.getState().current).toMatchObject({
        kind: TOAST_KIND.Undo,
        inverses: [{ payload: { theme: 'chalk' } }],
      });
      expect(h.dispatch(restTimerOff).ok).toBe(true);
    });

    it('takes no command made from its older rows until the app starts again', () => {
      const h = failing(2);
      expect(h.dispatch(settingsInput({ theme: 'night' })).ok).toBe(true);
      const before = snapshotLocalDb(h.db);
      for (const tried of [1, 2]) {
        expect(h.dispatch(restTimerOff), String(tried)).toMatchObject({
          ok: false,
          reason: DISPATCH_FAILURE.LocalApplyFailed,
        });
      }
      expect(h.gesture(() => h.dispatch(restTimerOff)).ok).toBe(false);
      expect(snapshotLocalDb(h.db)).toEqual(before);
      const again = createHarness(h.db);
      expect(again.store.getState().settings?.theme).toBe('night');
      expect(again.dispatch(restTimerOff).ok).toBe(true);
    });
  });
});
