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
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';
import { lostSetOf } from './restore-lost-set';

// Phone A replaced the workout ("Start new": no done set, so it is gone) while phone B,
// offline, logged sets in it: B's LogSet brings the workout back finished automatically, the
// running workout of A stays the only active one (decisions/commands.md).

const K = COMMAND_KIND;
const clock = fixedClock();
const W = TEST_ID.Workout;
const [W2, C2] = [testUuid(11), testUuid(22)];
const [S, S2, S3] = [TEST_ID.Set, testUuid(41), testUuid(43)];
const B = { deviceId: TEST_ID.OtherDevice };

const feed = () =>
  createMemoryModel({
    workouts: [makeWorkout()],
    user_exercises: [makeUserExercise()],
    workout_exercises: [makeWorkoutExercise(), makeWorkoutExercise({ id: C2, position: 1 })],
    sets: [makeSet(), makeSet({ id: S2, setNo: 2 }), makeSet({ id: S3, workoutExerciseId: C2 })],
  });
type Model = ReturnType<typeof feed>;

const restoreOf = (b: Model, setId: string) => {
  const restore = lostSetOf(b, setId);
  if (restore === null) throw new Error('phone B has the set');
  return restore;
};

/** LogSet of `setId` done at `n` seconds, as phone B (or `device`) sends it. */
const logOn = (b: Model, setId: string, n: number, device = B): CommandOf<typeof K.LogSet> => {
  const restore = restoreOf(b, setId);
  return makeCommand(
    K.LogSet,
    {
      setId,
      workoutExerciseId: b.getSet(setId)?.workoutExerciseId ?? '',
      weightKg: 100,
      reps: 5,
      seconds: null,
      distanceM: null,
      rpe: null,
      inputUnit: 'kg',
      inputValue: 100,
      plannedRestSec: null,
      actualRestSec: null,
      doneAt: testIsoAt(n),
      restore,
    },
    { ...device, clientTs: testIsoAt(n) },
  );
};

/** The server after phone A's "Start new": one StartWorkout of W2 that replaces W. */
const afterStartNew = (): Model => {
  const server = feed();
  const start = {
    workoutId: W2,
    templateId: null,
    templateVersionId: null,
    programRoundItemId: null,
    startedAt: testIsoAt(10),
    defaultRestSec: 90,
    displayUnit: 'kg' as const,
    replaces: W,
  };
  expect(server.execute(makeCommand(K.StartWorkout, start), clock).ok).toBe(true);
  expect(server.getWorkout(W)).toBeNull();
  return server;
};

describe('a set logged in a workout another phone discarded', () => {
  it('brings the workout back finished automatically; the new workout stays active', () => {
    const [b, server] = [feed(), afterStartNew()];
    expect(server.execute(logOn(b, S, 60), clock).ok).toBe(true);
    expect(server.getWorkout(W)).toMatchObject({
      startedAt: b.getWorkout(W)?.startedAt,
      finishedAt: testIsoAt(60),
      finishKind: 'auto',
      activeDeviceId: TEST_ID.OtherDevice,
      displayUnit: 'kg',
    });
    expect(server.getActiveWorkout(TEST_ID.User)?.id).toBe(W2);
    expect(server.getSetsOfExercise(TEST_ID.Card).map((s) => [s.id, s.status])).toEqual([
      [S, 'done'],
    ]);
  });

  it('later LogSets and EditSets of that phone land in it; finishedAt is the last doneAt', () => {
    const [b, server] = [feed(), afterStartNew()];
    for (const command of [logOn(b, S, 60), logOn(b, S2, 80), logOn(b, S3, 70)]) {
      expect(refusalOf(applyCommand(server, command, clock))).toBeNull();
      server.execute(command, clock);
    }
    const edit = makeCommand(
      K.EditSet,
      { setId: S, workoutExerciseId: TEST_ID.Card, reps: 9, restore: restoreOf(b, S) },
      { ...B, clientTs: testIsoAt(90) },
    );
    expect(server.execute(edit, clock).ok).toBe(true);
    expect(server.getWorkout(W)?.finishedAt).toBe(testIsoAt(80));
    const cards = server.getExercisesOfWorkout(W).map((card) => [card.id, card.position]);
    expect(cards).toEqual([
      [TEST_ID.Card, 0],
      [C2, 1],
    ]);
    expect(server.getSet(S)?.reps).toBe(9);
    expect(server.getSetsOfExercise(TEST_ID.Card).map((s) => s.id)).toEqual([S, S2]);
  });

  it('EditSet alone or a set done before the start are refused; any device may log in it', () => {
    const [b, server] = [feed(), afterStartNew()];
    const edit = makeCommand(
      K.EditSet,
      { setId: S, workoutExerciseId: TEST_ID.Card, reps: 9, restore: restoreOf(b, S) },
      B,
    );
    expect(refusalOf(applyCommand(server, edit, clock))).toBe(REFUSAL_REASON.WorkoutNotFound);
    expect(refusalOf(applyCommand(server, logOn(b, S, -60), clock))).toBe(
      REFUSAL_REASON.FinishBeforeStart,
    );
    server.execute(logOn(b, S, 60), clock);
    const third = { deviceId: testUuid(5) };
    expect(server.execute(logOn(b, S2, 70, third), clock).ok).toBe(true);
    expect(server.getWorkout(W)?.finishedAt).toBe(testIsoAt(70));
  });

  it('LogSet first: the discard is still refused', () => {
    const [b, server] = [feed(), feed()];
    server.execute(logOn(b, S, 60), clock);
    const discard = makeCommand(K.DiscardWorkout, { workoutId: W }, { clientTs: testIsoAt(30) });
    expect(refusalOf(applyCommand(server, discard, clock))).toBe(REFUSAL_REASON.WorkoutHasDoneSets);
  });
});
