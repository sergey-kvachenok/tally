import { describe, expect, it } from 'vitest';

import {
  addExercisePayload,
  createMemoryModel,
  fixedClock,
  makeCardSet,
  makeCommand,
  makeDoneSet,
  makeNote,
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  refusalOf,
  roundTrip,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { Command } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';

const K = COMMAND_KIND;
const clock = fixedClock();
const [C2, C3, NEW] = [testUuid(22), testUuid(23), testUuid(24)];
const OTHER_EXERCISE = testUuid(31);

/** A running workout with cards C (done set + card note), C2, C3 at 0, 1, 2. */
const feedModel = () =>
  createMemoryModel({
    workouts: [makeWorkout()],
    user_exercises: [makeUserExercise(), makeUserExercise({ id: OTHER_EXERCISE, name: 'Row' })],
    workout_exercises: [
      makeWorkoutExercise(),
      makeWorkoutExercise({ id: C2, position: 1 }),
      makeWorkoutExercise({ id: C3, position: 2 }),
    ],
    sets: [makeDoneSet(), makeSet({ id: testUuid(41), setNo: 2 })],
    notes: [makeNote({ workoutExerciseId: TEST_ID.Card })],
  });
const refuses = (command: Command) => refusalOf(applyCommand(feedModel(), command, clock));
const positions = (model: ReturnType<typeof feedModel>) =>
  model.getExercisesOfWorkout(TEST_ID.Workout).map((card) => card.id);

describe('AddExercise and RemoveExercise', () => {
  const add = makeCommand(
    K.AddExercise,
    addExercisePayload(NEW, 1, { sets: [makeCardSet({ id: testUuid(140) })] }),
  );

  it('inserts the card with its sets, later cards move down; undo removes it', () => {
    const model = feedModel();
    const trip = roundTrip(model, add, clock);
    expect(trip.undoResult?.ok).toBe(true);
    expect(trip.after).toEqual(trip.before);
    model.execute(add, clock);
    expect(positions(model)).toEqual([TEST_ID.Card, NEW, C2, C3]);
    expect(model.getSetsOfExercise(NEW)).toHaveLength(1);
  });

  it('removes a card with its done set and note, later cards move up; undo restores all', () => {
    const model = feedModel();
    const trip = roundTrip(
      model,
      makeCommand(K.RemoveExercise, { workoutExerciseId: TEST_ID.Card }),
      clock,
    );
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(K.AddExercise);
    expect(trip.undoResult?.ok).toBe(true);
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses a taken id, an unknown exercise, a group, a far position, a taken set id', () => {
    const payload = add.payload;
    expect(refuses(makeCommand(K.AddExercise, { ...payload, workoutExerciseId: C2 }))).toBe(
      REFUSAL_REASON.WorkoutExerciseExists,
    );
    expect(refuses(makeCommand(K.AddExercise, { ...payload, exerciseId: testUuid(39) }))).toBe(
      REFUSAL_REASON.ExerciseNotFound,
    );
    expect(refuses(makeCommand(K.AddExercise, { ...payload, supersetGroupId: testUuid(80) }))).toBe(
      REFUSAL_REASON.SupersetGroupNotFound,
    );
    expect(refuses(makeCommand(K.AddExercise, { ...payload, position: 4 }))).toBe(
      REFUSAL_REASON.PositionOutOfRange,
    );
    const takenSet = { ...payload, sets: [makeCardSet({ id: TEST_ID.Set })] };
    expect(refuses(makeCommand(K.AddExercise, takenSet))).toBe(REFUSAL_REASON.SetExists);
    const orphan = { ...payload, workoutId: testUuid(19) };
    expect(refuses(makeCommand(K.AddExercise, orphan))).toBe(REFUSAL_REASON.WorkoutNotFound);
    expect(refuses(makeCommand(K.RemoveExercise, { workoutExerciseId: NEW }))).toBe(
      REFUSAL_REASON.WorkoutExerciseNotFound,
    );
  });
});

describe('ReplaceExercise', () => {
  const replace = (newExerciseId: string, setId = testUuid(150)) =>
    makeCommand(K.ReplaceExercise, {
      workoutExerciseId: C2,
      newExerciseId,
      sets: [makeCardSet({ id: setId })],
    });

  it('takes the new exercise and sets in place; undo restores the card', () => {
    const model = feedModel();
    const trip = roundTrip(model, replace(OTHER_EXERCISE), clock);
    expect(trip.after).toEqual(trip.before);
    model.execute(replace(OTHER_EXERCISE), clock);
    expect(model.getWorkoutExercise(C2)).toMatchObject({
      exerciseId: OTHER_EXERCISE,
      replacedFromExerciseId: TEST_ID.Exercise,
      position: 1,
    });
    model.execute(replace(TEST_ID.Exercise, testUuid(151)), clock);
    expect(model.getWorkoutExercise(C2)?.replacedFromExerciseId).toBeNull();
  });

  it('refuses a card with done sets and an unknown exercise', () => {
    const done = makeCommand(K.ReplaceExercise, {
      ...replace(OTHER_EXERCISE).payload,
      workoutExerciseId: TEST_ID.Card,
    });
    expect(refuses(done)).toBe(REFUSAL_REASON.WorkoutExerciseHasDoneSets);
    expect(refuses(replace(testUuid(39)))).toBe(REFUSAL_REASON.ExerciseNotFound);
  });
});

describe('SkipExercise and UnskipExercise', () => {
  const skip = (reason: 'busy' | 'pain' | null) =>
    makeCommand(K.SkipExercise, { workoutExerciseId: C2, reason, skippedAt: testIsoAt(30) });

  it('skips; undo returns the card to pending', () => {
    const trip = roundTrip(feedModel(), skip(null), clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(K.UnskipExercise);
    expect(trip.after).toEqual(trip.before);
  });

  it('a second skip sets the reason; undo restores the previous one', () => {
    const model = feedModel();
    model.execute(skip(null), clock);
    const trip = roundTrip(model, skip('pain'), clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(K.SkipExercise);
    expect(trip.after).toEqual(trip.before);
  });

  it('brings back a skipped card; undo skips it again with its reason', () => {
    const model = feedModel();
    model.execute(skip('busy'), clock);
    const trip = roundTrip(model, makeCommand(K.UnskipExercise, { workoutExerciseId: C2 }), clock);
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses to bring back a card that is not skipped', () => {
    expect(refuses(makeCommand(K.UnskipExercise, { workoutExerciseId: C2 }))).toBe(
      REFUSAL_REASON.WorkoutExerciseNotSkipped,
    );
  });

  it('refuses to skip a done card', () => {
    const model = createMemoryModel({
      workouts: [makeWorkout()],
      workout_exercises: [makeWorkoutExercise({ status: 'done' })],
    });
    const done = makeCommand(K.SkipExercise, {
      ...skip(null).payload,
      workoutExerciseId: TEST_ID.Card,
    });
    expect(refusalOf(applyCommand(model, done, clock))).toBe(REFUSAL_REASON.WorkoutExerciseDone);
  });
});

describe('ReorderExercise', () => {
  const reorder = (order: string[]) =>
    makeCommand(K.ReorderExercise, { workoutId: TEST_ID.Workout, order, source: 'auto' });

  it('puts the cards in the given order; undo restores the previous order', () => {
    const model = feedModel();
    const trip = roundTrip(model, reorder([C3, TEST_ID.Card, C2]), clock);
    expect(trip.after).toEqual(trip.before);
    model.execute(reorder([C3, TEST_ID.Card, C2]), clock);
    expect(positions(model)).toEqual([C3, TEST_ID.Card, C2]);
  });

  it('refuses an order that does not name every card once', () => {
    expect(refuses(reorder([C3, C2]))).toBe(REFUSAL_REASON.OrderMismatch);
    expect(refuses(reorder([C3, C2, NEW]))).toBe(REFUSAL_REASON.OrderMismatch);
  });
});
