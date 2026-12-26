import { COMMAND_KIND, REFUSAL_REASON } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { failingDb } from '../db/testing/failing-db';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { createDispatchGroup, runInverses } from './dispatch-group';
import { DISPATCH_FAILURE } from './dispatch-types';
import { createHarness, openSettingsDb, settingsInput } from './testing/harness';

const message = { key: MESSAGE_KEY.ToastUpdateSettings };

/** Valid, and refused: the phone has no such exercise. */
const REFUSED = { kind: COMMAND_KIND.DeleteExercise, payload: { id: testUuid(99) } } as const;

const setup = () => {
  const db = failingDb(openSettingsDb());
  const h = createHarness(db);
  const reported: string[] = [];
  const report = (kind: string, operation: string) => reported.push(`${kind}: ${operation}`);
  return { h, db, reported, group: createDispatchGroup({ ...h, report }) };
};

const settingsOf = (h: ReturnType<typeof setup>['h']) => {
  const settings = h.store.getState().settings;
  return { theme: settings?.theme, restTimerEnabled: settings?.restTimerEnabled };
};

describe('dispatchGroup: one gesture, several commands, one "Undo"', () => {
  it('applies every command and offers one undo of all of them, newest first', () => {
    const { h, group } = setup();
    const results = group(
      [settingsInput({ theme: 'night' }), settingsInput({ restTimerEnabled: false })],
      message,
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect(settingsOf(h)).toEqual({ theme: 'night', restTimerEnabled: false });
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('expected one undo toast');
    expect(toast.inverses.map((inverse) => inverse.payload)).toEqual([
      { restTimerEnabled: true },
      { theme: 'chalk' },
    ]);
    expect(runInverses(h.dispatch, toast.inverses, h.gesture)).toBeNull();
    expect(settingsOf(h)).toEqual({ theme: 'chalk', restTimerEnabled: true });
  });

  it('a refused command rolls back the ones already applied and says the gesture failed', () => {
    const { h, group } = setup();
    const [before, shown] = [snapshotLocalDb(h.db), h.store.getState()];
    const results = group([settingsInput({ theme: 'night' }), REFUSED], message);
    expect(results).toMatchObject([
      { ok: false },
      { ok: false, refusal: REFUSAL_REASON.ExerciseNotFound },
    ]);
    expect(h.store.getState()).toEqual(shown);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(h.toasts.getState().current).toMatchObject({
      kind: 'refusal',
      message: { key: MESSAGE_KEY.ToastGestureFailed },
    });
  });

  it('whose transaction cannot end is answered as failed, reported and leaves nothing', () => {
    const { h, db, group, reported } = setup();
    const [before, shown] = [snapshotLocalDb(h.db), h.store.getState()];
    db.failOnce('RELEASE tx_0');
    const results = group([settingsInput({ theme: 'night' })], message);
    expect(results).toMatchObject([{ ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed }]);
    expect(reported).toEqual(['local_apply: a group of commands not applied']);
    expect(h.store.getState()).toEqual(shown);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(h.toasts.getState().current).toMatchObject({
      kind: 'refusal',
      message: { key: MESSAGE_KEY.ToastGestureFailed },
    });
  });

  it.each([
    ['cannot begin', 'SAVEPOINT tx_0', settingsInput({ theme: 'night' })],
    ['is refused at its first command', 'nothing', REFUSED],
  ])('that %s answers for every command, none of them applied', (_name, failing, first) => {
    const { h, db, group } = setup();
    const before = snapshotLocalDb(h.db);
    db.failOnce(failing);
    const results = group([first, settingsInput({ restTimerEnabled: false })], message);
    expect(results.map(({ ok }) => ok)).toEqual([false, false]);
    expect(snapshotLocalDb(h.db)).toEqual(before);
  });

  it('never throws, whatever the toast does', () => {
    const { h, group, reported } = setup();
    h.toasts.subscribe(() => {
      throw new Error('a toast');
    });
    const night = settingsInput({ theme: 'night' });
    expect(group([night], message).map(({ ok }) => ok)).toEqual([true]);
    expect(reported).toEqual(['local_apply: the toast of a group not shown']);
    expect(settingsOf(h).theme).toBe('night');
    expect(group([REFUSED], message).map(({ ok }) => ok)).toEqual([false]);
  });

  it('a refused inverse rolls the whole undo back (nothing half undone)', () => {
    const { h } = setup();
    h.dispatch(settingsInput({ theme: 'night' }));
    const [before, shown] = [snapshotLocalDb(h.db), h.store.getState()];
    const back = { kind: COMMAND_KIND.UpdateSettings, payload: { theme: 'chalk' } } as const;
    expect(runInverses(h.dispatch, [back, REFUSED], h.gesture)).toBe(DISPATCH_FAILURE.Refused);
    expect(h.store.getState()).toEqual(shown);
    expect(snapshotLocalDb(h.db)).toEqual(before);
  });
});
