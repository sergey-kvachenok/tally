import { COMMAND_KIND, COMMAND_PRIORITY, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { UI_EVENT_KIND } from '@tally/shared/model';
import { TEST_SET_REF, TEST_ID, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { isOutboxKind } from './dispatch';
import { DISPATCH_FAILURE } from './dispatch-types';
import { selectIsOfflineIndicatorOn } from './selectors';
import { createHarness, startWorkoutInput } from './testing/harness';

const uiEventInput = {
  kind: COMMAND_KIND.LogUiEvent,
  source: COMMAND_SOURCE.Ui,
  payload: ({ newId, now }: { newId: () => string; now: string }) => ({
    eventId: newId(),
    kind: UI_EVENT_KIND.ScreenView,
    screen: 'today',
    element: null,
    occurredAt: now,
  }),
} as const;

describe('dispatch', () => {
  it('applies locally, projects into the store and enqueues', () => {
    const h = createHarness();
    const result = h.dispatch(startWorkoutInput());
    expect(result.ok).toBe(true);
    const workout = h.store.getState().workout;
    expect(workout).not.toBeNull();
    expect(createSqliteReadModel(h.db, TEST_ID.User).getActiveWorkout(TEST_ID.User)).toEqual(
      workout,
    );
    expect(countPending(h.db)).toEqual({ normal: 1, low: 0 });
    expect(h.store.getState().sync.pendingNormal).toBe(1);
    expect(h.triggers()).toBe(1);
  });

  it('stores the rows the local apply wrote with the outbox row', () => {
    const h = createHarness();
    const result = h.dispatch(startWorkoutInput());
    if (!result.ok) throw new Error('expected applied');
    const id = (result.command.payload as { workoutId: string }).workoutId;
    const [row] = h.db.all('select touched from outbox');
    expect(JSON.parse(String(row?.touched))).toEqual([{ table: 'workouts', id }]);
  });

  it('builds the envelope: dispatch-made ids, clock time, device and source', () => {
    const h = createHarness();
    const result = h.dispatch(startWorkoutInput());
    if (!result.ok) throw new Error('expected applied');
    expect(result.command).toMatchObject({
      deviceId: TEST_ID.Device,
      source: COMMAND_SOURCE.Ui,
      priority: COMMAND_PRIORITY.Normal,
    });
    expect(Object.values(result.command.payload)).not.toContain(result.command.commandId);
    expect(result.command.clientTs).toBe(testIsoAt(1));
  });

  it('posts an "Undo" toast described before apply, carrying the inverse', () => {
    const h = createHarness();
    h.dispatch(startWorkoutInput());
    const toast = h.toasts.getState().current;
    expect(toast).toMatchObject({
      kind: 'undo',
      message: { key: MESSAGE_KEY.ToastStartWorkout },
      inverses: [{ kind: COMMAND_KIND.DiscardWorkout }],
    });
  });

  it('undoes through the inverse without a second toast', () => {
    const h = createHarness();
    h.dispatch(startWorkoutInput());
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('expected an undo toast');
    h.toasts.setState({ current: null });
    const [inverse] = toast.inverses;
    if (inverse === undefined) throw new Error('expected one inverse');
    const undo = h.dispatch({ ...inverse, source: COMMAND_SOURCE.Ui }, { undoable: false });
    expect(undo.ok).toBe(true);
    expect(h.store.getState().workout).toBeNull();
    expect(h.toasts.getState().current).toBeNull();
    expect(countPending(h.db).normal).toBe(2);
  });

  it('returns a refusal, writes nothing and enqueues nothing', () => {
    const h = createHarness();
    const result = h.dispatch({
      kind: COMMAND_KIND.DeleteSet,
      source: COMMAND_SOURCE.Ui,
      payload: TEST_SET_REF,
    });
    expect(result).toEqual({
      ok: false,
      reason: DISPATCH_FAILURE.Refused,
      refusal: 'set_not_found',
    });
    expect(countPending(h.db)).toEqual({ normal: 0, low: 0 });
    expect(h.toasts.getState().current).toBeNull();
    expect(h.triggers()).toBe(0);
  });

  it('refuses an invalid payload with issues, never throwing', () => {
    const h = createHarness();
    const result = h.dispatch({
      kind: COMMAND_KIND.DeleteSet,
      source: COMMAND_SOURCE.Ui,
      payload: { setId: 'not-a-uuid', workoutExerciseId: TEST_ID.Card },
    });
    expect(result.ok).toBe(false);
    if (result.ok || result.reason !== DISPATCH_FAILURE.Invalid)
      throw new Error('expected invalid');
    expect(result.issues.map((i) => i.path)).toContain('payload.setId');
    expect(countPending(h.db).normal).toBe(0);
  });

  it('sends telemetry at low priority: no local row, no toast, no indicator', () => {
    const h = createHarness();
    h.store.setState({ sync: { ...h.store.getState().sync, online: true } });
    const result = h.dispatch(uiEventInput);
    expect(result.ok && result.command.priority).toBe(COMMAND_PRIORITY.Low);
    expect(countPending(h.db)).toEqual({ normal: 0, low: 1 });
    expect(h.toasts.getState().current).toBeNull();
    expect(selectIsOfflineIndicatorOn(h.store.getState())).toBe(false);
  });

  it('keeps unchanged store slices referentially stable', () => {
    const h = createHarness();
    h.dispatch(startWorkoutInput());
    const before = h.store.getState();
    h.dispatch(uiEventInput);
    const after = h.store.getState();
    expect(after.workout).toBe(before.workout);
    expect(after.cardIds).toBe(before.cardIds);
    expect(after.setsById).toBe(before.setsById);
    expect(after.setIdsByCard).toBe(before.setIdsByCard);
  });

  it('never throws: a failing local apply writes nothing, answers and reports once', () => {
    const h = createHarness();
    h.db.exec('DROP TABLE outbox');
    const result = h.dispatch(startWorkoutInput());
    expect(result).toMatchObject({ ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed });
    expect(h.db.all('select id from workouts')).toEqual([]);
    expect(h.reported).toEqual(['local_apply']);
    expect(h.triggers()).toBe(0);
  });

  it('a toast that throws after the apply is reported; the command stays applied', () => {
    const h = createHarness();
    h.toasts.setState = () => {
      throw new Error('toast host gone');
    };
    const result = h.dispatch(startWorkoutInput());
    expect(result.ok).toBe(true);
    expect(countPending(h.db).normal).toBe(1);
    expect(h.reported).toEqual(['local_apply']);
    expect(h.triggers()).toBe(1);
  });

  it('keeps local kinds out of the outbox', () => {
    expect(isOutboxKind(COMMAND_KIND.SetDraft)).toBe(false);
    expect(isOutboxKind(COMMAND_KIND.ActivateRow)).toBe(false);
    expect(isOutboxKind(COMMAND_KIND.LogSet)).toBe(true);
    expect(isOutboxKind(COMMAND_KIND.LogUiEvent)).toBe(true);
  });
});
