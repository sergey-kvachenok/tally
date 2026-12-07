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
  testIsoAt,
  testUuid,
} from '../../testing';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';

// "Start new" closes the workout it replaces if it still runs (decisions/commands.md): finished
// automatically at its last done set, or gone without one; undo leaves no running workout.

const K = COMMAND_KIND;
const clock = fixedClock();
const W = TEST_ID.Workout;
const [W2, S2] = [testUuid(11), testUuid(41)];
const done = (id: string, at: number) =>
  makeSet({ id, setNo: id === S2 ? 2 : 1, status: 'done', doneAt: testIsoAt(at) });

const running = (sets = [done(TEST_ID.Set, 90), done(S2, 60)]) =>
  createMemoryModel({
    workouts: [makeWorkout()],
    user_exercises: [makeUserExercise()],
    workout_exercises: [makeWorkoutExercise()],
    sets,
    notes: [makeNote()],
  });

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
    const model = running([makeSet()]);
    expect(model.execute(start(W), clock).ok).toBe(true);
    expect(model.getWorkout(W)).toBeNull();
    expect(model.getSet(TEST_ID.Set)).toBeNull();
    expect(model.getNotesOfWorkout(W)).toEqual([]);
    expect(model.getActiveWorkout(TEST_ID.User)?.id).toBe(W2);
  });

  it('without replaces, or replacing another workout, a running one still refuses', () => {
    for (const command of [start(), start(testUuid(12))]) {
      expect(refusalOf(applyCommand(running(), command, clock))).toBe(
        REFUSAL_REASON.ActiveWorkoutExists,
      );
    }
  });

  it('undo discards the new workout: none runs, the old one stays in history', () => {
    const model = running();
    const result = model.execute(start(W), clock);
    const undo = inverseOf(result);
    if (undo === null) throw new Error('StartWorkout has an inverse');
    expect(model.execute(undo, clock).ok).toBe(true);
    expect(model.getActiveWorkout(TEST_ID.User)).toBeNull();
    expect(model.getWorkout(W)?.finishKind).toBe('auto');
  });
});
