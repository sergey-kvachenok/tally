import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  fixedClock,
  makeCommand,
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  roundTrip,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import { COMMAND_KIND } from '../vocabulary';
import { REFUSAL_REASON } from '../refusal';
import { applyCommand } from './apply-command';

const clock = fixedClock();
const NEW_WORKOUT = testUuid(100);
const finished = makeWorkout({ finishedAt: testIsoAt(3600), finishKind: 'manual' });

const start = makeCommand(COMMAND_KIND.StartWorkout, {
  workoutId: NEW_WORKOUT,
  templateId: null,
  templateVersionId: null,
  programRoundItemId: null,
  startedAt: testIsoAt(0),
  defaultRestSec: 90,
  displayUnit: 'kg',
});
const discard = makeCommand(COMMAND_KIND.DiscardWorkout, { workoutId: TEST_ID.Workout });
const finish = makeCommand(COMMAND_KIND.FinishWorkout, {
  workoutId: TEST_ID.Workout,
  finishedAt: testIsoAt(3600),
  finishKind: 'manual',
});
const reopen = makeCommand(COMMAND_KIND.ReopenWorkout, { workoutId: TEST_ID.Workout });
const claim = makeCommand(
  COMMAND_KIND.ClaimWorkout,
  { workoutId: TEST_ID.Workout, activeDeviceId: TEST_ID.OtherDevice },
  { deviceId: TEST_ID.OtherDevice },
);

describe('StartWorkout', () => {
  it('creates the active workout on the dispatching device; undo discards it', () => {
    const model = createMemoryModel();
    const trip = roundTrip(model, start, clock);
    expect(trip.result.ok && trip.result.changes[0]).toMatchObject({
      table: 'workouts',
      op: 'upsert',
      row: { id: NEW_WORKOUT, activeDeviceId: TEST_ID.Device, finishedAt: null },
    });
    expect(trip.undoResult?.ok).toBe(true);
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses a second active workout and a reused workout id', () => {
    const running = createMemoryModel({ workouts: [makeWorkout()] });
    expect(applyCommand(running, start, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.ActiveWorkoutExists,
    });
    const reused = createMemoryModel({ workouts: [makeWorkout({ ...finished, id: NEW_WORKOUT })] });
    expect(applyCommand(reused, start, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.WorkoutExists,
    });
  });

  it('gives the same result when applied twice to the same state', () => {
    const model = createMemoryModel();
    expect(applyCommand(model, start, clock)).toEqual(applyCommand(model, start, clock));
  });
});

describe('DiscardWorkout', () => {
  it('deletes the workout with its cards and pending sets', () => {
    const model = createMemoryModel({
      workouts: [makeWorkout()],
      workout_exercises: [makeWorkoutExercise()],
      sets: [makeSet()],
    });
    const result = model.execute(discard, clock);
    expect(result.ok && result.changes.map((c) => `${c.op}:${c.table}`)).toEqual([
      'delete:sets',
      'delete:workout_exercises',
      'delete:workouts',
    ]);
    expect(result.ok && result.inverse).toBeUndefined();
    expect(model.rows('workouts')).toEqual([]);
    expect(model.rows('sets')).toEqual([]);
  });

  it('refuses when a set is done, when finished, when missing', () => {
    const done = createMemoryModel({
      workouts: [makeWorkout()],
      workout_exercises: [makeWorkoutExercise()],
      sets: [makeSet({ status: 'done', doneAt: testIsoAt(60) })],
    });
    const refusal = (m: ReturnType<typeof createMemoryModel>) => {
      const result = applyCommand(m, discard, clock);
      return result.ok ? null : result.refusal;
    };
    expect(refusal(done)).toBe(REFUSAL_REASON.WorkoutHasDoneSets);
    expect(refusal(createMemoryModel({ workouts: [finished] }))).toBe(
      REFUSAL_REASON.WorkoutFinished,
    );
    expect(refusal(createMemoryModel())).toBe(REFUSAL_REASON.WorkoutNotFound);
  });

  it('treats a workout in the trash as missing', () => {
    const trashed = createMemoryModel({ workouts: [makeWorkout({ deletedAt: testIsoAt(10) })] });
    expect(applyCommand(trashed, discard, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.WorkoutNotFound,
    });
  });
});

describe('ClaimWorkout', () => {
  it('moves the workout to the claiming device; undo moves it back', () => {
    const model = createMemoryModel({ workouts: [makeWorkout()] });
    const trip = roundTrip(model, claim, clock);
    expect(trip.result.ok && trip.result.inverse).toEqual({
      kind: COMMAND_KIND.ClaimWorkout,
      payload: { workoutId: TEST_ID.Workout, activeDeviceId: TEST_ID.Device },
    });
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses a finished workout', () => {
    const model = createMemoryModel({ workouts: [finished] });
    expect(applyCommand(model, claim, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.WorkoutFinished,
    });
  });
});

describe('FinishWorkout', () => {
  it('finishes; undo reopens to the same state', () => {
    const model = createMemoryModel({ workouts: [makeWorkout()] });
    const trip = roundTrip(model, finish, clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(COMMAND_KIND.ReopenWorkout);
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses a finish before the start and a second finish', () => {
    const late = createMemoryModel({ workouts: [makeWorkout({ startedAt: testIsoAt(7200) })] });
    expect(applyCommand(late, finish, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.FinishBeforeStart,
    });
    const done = createMemoryModel({ workouts: [finished] });
    expect(applyCommand(done, finish, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.WorkoutFinished,
    });
  });
});

describe('ReopenWorkout', () => {
  it('reopens; undo finishes with the original time and kind', () => {
    const model = createMemoryModel({ workouts: [finished] });
    const trip = roundTrip(model, reopen, clock);
    expect(trip.result.ok && trip.result.inverse).toEqual({
      kind: COMMAND_KIND.FinishWorkout,
      payload: { workoutId: TEST_ID.Workout, finishedAt: testIsoAt(3600), finishKind: 'manual' },
    });
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses a running workout and a reopen while another one runs', () => {
    const running = createMemoryModel({ workouts: [makeWorkout()] });
    expect(applyCommand(running, reopen, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.WorkoutNotFinished,
    });
    const other = makeWorkout({ id: NEW_WORKOUT });
    const busy = createMemoryModel({ workouts: [finished, other] });
    expect(applyCommand(busy, reopen, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.ActiveWorkoutExists,
    });
  });
});
