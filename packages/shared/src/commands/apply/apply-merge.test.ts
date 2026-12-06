import { describe, expect, it } from 'vitest';

import {
  addExercisePayload,
  createMemoryModel,
  fixedClock,
  makeCardSet,
  makeCommand,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  roundTrip,
  TEST_ID,
  testUuid,
  upsertExercisePayload,
} from '../../testing';
import { COMMAND_KIND } from '../vocabulary';

// Work done offline on a second device merges instead of being refused
// (decisions/commands.md): a card past the end lands at the end, a reorder applies to the
// cards it knows, a second library row of one catalog exercise merges into the live one.

const K = COMMAND_KIND;
const clock = fixedClock();
const [C2, NEW] = [testUuid(22), testUuid(24)];
const CATALOG = testUuid(90);
const [LIVE, SECOND] = [testUuid(33), testUuid(34)];

const twoCards = () =>
  createMemoryModel(
    {
      workouts: [makeWorkout()],
      user_exercises: [makeUserExercise()],
      workout_exercises: [makeWorkoutExercise(), makeWorkoutExercise({ id: C2, position: 1 })],
    },
    TEST_ID.User,
    [CATALOG],
  );
const order = (m: ReturnType<typeof twoCards>) =>
  m.getExercisesOfWorkout(TEST_ID.Workout).map((card) => card.id);

describe('AddExercise past the end', () => {
  it('lands at the end; undo removes it', () => {
    const m = twoCards();
    const add = makeCommand(K.AddExercise, addExercisePayload(NEW, 7));
    expect(roundTrip(m, add, clock).after).toEqual(m.domainState());
    m.execute(add, clock);
    expect(order(m)).toEqual([TEST_ID.Card, C2, NEW]);
    expect(m.getWorkoutExercise(NEW)?.position).toBe(2);
  });
});

describe('ReorderExercise with cards it does not know', () => {
  it('ignores unknown ids, unnamed cards follow in their order; undo restores', () => {
    const m = twoCards();
    m.execute(makeCommand(K.AddExercise, addExercisePayload(NEW, 2)), clock);
    const reorder = makeCommand(K.ReorderExercise, {
      workoutId: TEST_ID.Workout,
      order: [C2, testUuid(99)],
      source: 'manual',
    });
    const trip = roundTrip(m, reorder, clock);
    expect(trip.after).toEqual(trip.before);
    m.execute(reorder, clock);
    expect(order(m)).toEqual([C2, TEST_ID.Card, NEW]);
  });
});

describe('UpsertExercise of a catalog exercise the account already has', () => {
  it('merges the second row into the live one; its cards land on the live row', () => {
    const m = twoCards();
    const touch = (id: string) => upsertExercisePayload(id, { catalogId: CATALOG, name: null });
    m.execute(makeCommand(K.UpsertExercise, touch(LIVE)), clock);
    m.execute(makeCommand(K.UpsertExercise, touch(SECOND)), clock);
    expect(m.getExercise(SECOND)?.mergedInto).toBe(LIVE);
    expect(m.getExerciseByCatalogId(CATALOG)?.id).toBe(LIVE);
    const add = addExercisePayload(NEW, 2, {
      exerciseId: SECOND,
      sets: [makeCardSet({ id: testUuid(140) })],
    });
    expect(m.execute(makeCommand(K.AddExercise, add), clock).ok).toBe(true);
    expect(m.getWorkoutExercise(NEW)?.exerciseId).toBe(LIVE);
    expect(m.getSetsOfExercise(NEW)).toHaveLength(1);
  });

  it('an edit of the merged row changes the live row; undo restores it', () => {
    const m = twoCards();
    const touch = (id: string, stepKg = 2.5) =>
      upsertExercisePayload(id, { catalogId: CATALOG, name: null, stepKg });
    m.execute(makeCommand(K.UpsertExercise, touch(LIVE)), clock);
    m.execute(makeCommand(K.UpsertExercise, touch(SECOND)), clock);
    const trip = roundTrip(m, makeCommand(K.UpsertExercise, touch(SECOND, 1)), clock);
    expect(trip.after).toEqual(trip.before);
    m.execute(makeCommand(K.UpsertExercise, touch(SECOND, 1)), clock);
    expect(m.getExercise(LIVE)?.stepKg).toBe(1);
    expect(m.getExercise(SECOND)?.stepKg).toBe(2.5);
  });
});
