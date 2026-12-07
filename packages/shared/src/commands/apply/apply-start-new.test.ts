import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  fixedClock,
  inverseOf,
  makeCommand,
  makeNote,
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  refusalOf,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { WorkoutDraft } from '../../model/workout-draft';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';
import { lostSetOf } from './restore-lost-set';

// "Start new" closes the workout it replaces if it still runs (decisions/commands.md): finished
// automatically at its last done set, or gone without one; "Undo" brings it back as it was.

const K = COMMAND_KIND;
const clock = fixedClock();
const W = TEST_ID.Workout;
const [W2, S2] = [testUuid(11), testUuid(41)];
const done = (id: string, at: number) =>
  makeSet({ id, setNo: id === S2 ? 2 : 1, status: 'done', doneAt: testIsoAt(at) });

const DRAFT: WorkoutDraft = {
  id: W,
  userId: TEST_ID.User,
  workoutExerciseId: TEST_ID.Card,
  setId: TEST_ID.Set,
  weightKg: 80,
  reps: null,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: null,
  inputValue: null,
  createdAt: TEST_NOW,
  updatedAt: TEST_NOW,
  clientTs: TEST_NOW,
};

/** W running with card C, its sets, a workout note and a card note, and (optionally) a draft. */
const running = (sets = [done(TEST_ID.Set, 90), done(S2, 60)], draft = false) =>
  createMemoryModel({
    workouts: [makeWorkout()],
    user_exercises: [makeUserExercise()],
    workout_exercises: [makeWorkoutExercise()],
    sets,
    notes: [makeNote(), makeNote({ id: testUuid(72), workoutExerciseId: TEST_ID.Card })],
    workout_drafts: draft ? [DRAFT] : [],
  });

const logValues = {
  weightKg: 100,
  reps: 5,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: 'kg' as const,
  inputValue: 100,
  plannedRestSec: null,
  actualRestSec: null,
};

const start = (replaces?: string) =>
  makeCommand(
    K.StartWorkout,
    {
      workoutId: W2,
      templateId: null,
      templateVersionId: null,
      programRoundItemId: null,
      startedAt: testIsoAt(120),
      defaultRestSec: 90,
      displayUnit: 'kg',
      ...(replaces === undefined ? {} : { replaces }),
    },
    { deviceId: TEST_ID.OtherDevice },
  );

describe('StartWorkout that replaces a running workout', () => {
  it('finishes it automatically at its last done set; the new one is the active one', () => {
    const model = running();
    expect(model.execute(start(W), clock).ok).toBe(true);
    expect(model.getWorkout(W)).toMatchObject({ finishedAt: testIsoAt(90), finishKind: 'auto' });
    expect(model.getActiveWorkout(TEST_ID.User)?.id).toBe(W2);
  });

  it('deletes it with its cards, sets and notes when it has no done set', () => {
    const model = running([makeSet()], true);
    expect(model.execute(start(W), clock).ok).toBe(true);
    expect(model.getWorkout(W)).toBeNull();
    expect(model.getSet(TEST_ID.Set)).toBeNull();
    expect(model.getNotesOfWorkout(W)).toEqual([]);
    expect(model.getWorkoutDraft(W)).toBeNull();
    expect(model.getActiveWorkout(TEST_ID.User)?.id).toBe(W2);
  });

  it('without replaces, or replacing another workout, a running one still refuses', () => {
    for (const command of [start(), start(testUuid(12))]) {
      expect(refusalOf(applyCommand(running(), command, clock))).toBe(
        REFUSAL_REASON.ActiveWorkoutExists,
      );
    }
  });

  it.each([
    [
      'with a done set (finished, then reopened)',
      [done(TEST_ID.Set, 90), makeSet({ id: S2, setNo: 2 })],
    ],
    ['without one (deleted, then made again)', [makeSet(), makeSet({ id: S2, setNo: 2 })]],
  ])('undo brings the old workout back as it was, %s', (_, sets) => {
    const model = running(sets, true);
    const before = model.domainState();
    const result = model.execute(start(W), clock);
    const undo = inverseOf(result);
    if (undo === null) throw new Error('StartWorkout has an inverse');
    expect(model.execute(undo, clock).ok).toBe(true);
    expect(model.domainState()).toEqual(before);
    expect(model.getWorkout(W2)).toBeNull();
    expect(model.getActiveWorkout(TEST_ID.User)?.id).toBe(W);
  });

  it("undo after another phone brought the old workout back keeps that phone's set", () => {
    const [b, model] = [
      running([makeSet(), makeSet({ id: S2, setNo: 2 })]),
      running([makeSet(), makeSet({ id: S2, setNo: 2 })]),
    ];
    const undo = inverseOf(model.execute(start(W), clock));
    if (undo === null) throw new Error('StartWorkout has an inverse');
    const restore = lostSetOf(b, S2);
    if (restore === null) throw new Error('phone B has the set');
    const log = makeCommand(
      K.LogSet,
      { ...logValues, setId: S2, workoutExerciseId: TEST_ID.Card, doneAt: testIsoAt(150), restore },
      { deviceId: TEST_ID.OtherDevice, clientTs: testIsoAt(150) },
    );
    expect(model.execute(log, clock).ok).toBe(true);
    expect(model.execute(undo, clock).ok).toBe(true);
    expect(model.getActiveWorkout(TEST_ID.User)?.id).toBe(W);
    expect(model.getSetsOfExercise(TEST_ID.Card).map((s) => [s.id, s.setNo, s.status])).toEqual([
      [TEST_ID.Set, 1, 'pending'],
      [S2, 2, 'done'],
    ]);
    expect(model.getNotesOfWorkout(W)).toHaveLength(2);
  });
});
