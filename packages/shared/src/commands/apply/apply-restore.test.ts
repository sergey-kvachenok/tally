import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  fixedClock,
  makeCommand,
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  refusalOf,
  replacementCard,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';
import { lostSetOf } from './restore-lost-set';

// A set logged or fixed on phone B comes back with its card when phone A removed the set, the
// card, or replaced the card in the running workout (decisions/commands.md).

const K = COMMAND_KIND;
const clock = fixedClock();
const [C, C2, Y] = [TEST_ID.Card, testUuid(22), testUuid(25)];
const [S, S2] = [TEST_ID.Set, testUuid(41)];
const OTHER = testUuid(31);

const feed = (finishedAt: string | null = null) =>
  createMemoryModel({
    workouts: [makeWorkout(finishedAt === null ? {} : { finishedAt, finishKind: 'manual' })],
    user_exercises: [makeUserExercise(), makeUserExercise({ id: OTHER })],
    workout_exercises: [makeWorkoutExercise(), makeWorkoutExercise({ id: C2, position: 1 })],
    sets: [makeSet(), makeSet({ id: S2, setNo: 2 })],
  });

/** LogSet of `setId` on card C carrying the set as phone B had it. */
const logOnB = (model: ReturnType<typeof feed>, setId: string): CommandOf<typeof K.LogSet> => {
  const restore = lostSetOf(model, setId);
  if (restore === null) throw new Error('phone B has the set');
  return makeCommand(K.LogSet, {
    setId,
    workoutExerciseId: C,
    weightKg: 100,
    reps: 5,
    seconds: null,
    distanceM: null,
    rpe: null,
    inputUnit: 'kg',
    inputValue: 100,
    plannedRestSec: null,
    actualRestSec: null,
    doneAt: testIsoAt(60),
    restore,
  });
};
const order = (m: ReturnType<typeof feed>) =>
  m.getExercisesOfWorkout(TEST_ID.Workout).map((card) => [card.id, card.exerciseId]);

describe('a set logged on another phone brings its card back', () => {
  it('after RemoveExercise: the card returns in place with this set, done', () => {
    const [b, server] = [feed(), feed()];
    server.execute(makeCommand(K.RemoveExercise, { workoutExerciseId: C }), clock);
    expect(server.execute(logOnB(b, S), clock).ok).toBe(true);
    expect(order(server)).toEqual([
      [C, TEST_ID.Exercise],
      [C2, TEST_ID.Exercise],
    ]);
    expect(server.getSetsOfExercise(C).map((s) => [s.id, s.status])).toEqual([[S, 'done']]);
  });

  it('after a replace in the running workout: the old card returns above the new one', () => {
    const [b, server] = [feed(), feed()];
    const card = replacementCard(Y, OTHER);
    server.execute(makeCommand(K.ReplaceExercise, { workoutExerciseId: C, card }), clock);
    server.execute(logOnB(b, S), clock);
    server.execute(logOnB(b, S2), clock);
    expect(order(server)).toEqual([
      [C, TEST_ID.Exercise],
      [Y, OTHER],
      [C2, TEST_ID.Exercise],
    ]);
    expect(server.getSetsOfExercise(C).map((s) => s.id)).toEqual([S, S2]);
  });

  it('after DeleteSet: the set returns, after the last one if its number was taken', () => {
    const [b, server] = [feed(), feed()];
    server.execute(makeCommand(K.DeleteSet, { setId: S, workoutExerciseId: C }), clock);
    server.execute(
      makeCommand(K.RestoreSet, { set: makeSet({ id: testUuid(42), setNo: 1 }) }),
      clock,
    );
    server.execute(logOnB(b, S), clock);
    expect(server.getSetsOfExercise(C).map((s) => [s.id, s.setNo])).toEqual([
      [testUuid(42), 1],
      [S2, 2],
      [S, 3],
    ]);
  });

  it('EditSet brings a set back into history; LogSet needs a running workout', () => {
    const finished = testIsoAt(3600);
    const [b, server] = [feed(finished), feed(finished)];
    server.execute(makeCommand(K.RemoveExercise, { workoutExerciseId: C }), clock);
    const restore = lostSetOf(b, S);
    if (restore === null) throw new Error('phone B has the set');
    const edit = makeCommand(K.EditSet, { setId: S, workoutExerciseId: C, reps: 7, restore });
    expect(refusalOf(applyCommand(server, logOnB(b, S), clock))).toBe(
      REFUSAL_REASON.WorkoutFinished,
    );
    expect(server.execute(edit, clock).ok).toBe(true);
    expect(server.getSet(S)?.reps).toBe(7);
  });

  it('without restore, or in a discarded workout, the set stays lost', () => {
    const [b, server] = [feed(), feed()];
    server.execute(makeCommand(K.RemoveExercise, { workoutExerciseId: C }), clock);
    const { restore, ...bare } = logOnB(b, S).payload;
    expect(restore).toBeDefined();
    expect(refusalOf(applyCommand(server, makeCommand(K.LogSet, bare), clock))).toBe(
      REFUSAL_REASON.SetNotFound,
    );
    const gone = feed();
    gone.execute(makeCommand(K.DiscardWorkout, { workoutId: TEST_ID.Workout }), clock);
    expect(refusalOf(applyCommand(gone, logOnB(b, S), clock))).toBe(REFUSAL_REASON.WorkoutNotFound);
  });
});

describe('a delete never removes work another device did later', () => {
  it('RemoveExercise, DeleteSet and a running replace arriving after a later edit are refused', () => {
    const later = { clientTs: testIsoAt(30) };
    const early = { clientTs: testIsoAt(20) };
    const server = feed();
    server.execute(
      makeCommand(K.EditSet, { setId: S2, workoutExerciseId: C, reps: 4 }, later),
      clock,
    );
    const remove = makeCommand(K.RemoveExercise, { workoutExerciseId: C }, early);
    const del = makeCommand(K.DeleteSet, { setId: S2, workoutExerciseId: C }, early);
    const card = replacementCard(Y, OTHER);
    const replace = makeCommand(K.ReplaceExercise, { workoutExerciseId: C, card }, early);
    for (const command of [remove, del, replace]) {
      expect(refusalOf(applyCommand(server, command, clock)), command.kind).toBe(
        REFUSAL_REASON.WrittenLater,
      );
    }
    expect(
      refusalOf(
        applyCommand(
          server,
          makeCommand(K.DeleteSet, { setId: S, workoutExerciseId: C }, early),
          clock,
        ),
      ),
    ).toBeNull();
  });
});
