import { describe, expect, it } from 'vitest';

import { EXERCISE_SETS_MAX, EXERCISE_TYPE } from '../../model/exercise-constants';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  inverseOf,
  makeCommand,
  makeFinishedWorkout,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  type MemoryModel,
  roundTrip,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { PayloadOf } from '../command';
import { parseCommand } from '../command';
import { COMMAND_KIND } from '../vocabulary';
import { deleteRow, upsertRow } from './row-change-builders';

const { Workouts, WorkoutExercises, WorkoutSets } = TABLE_NAME;
const refused = (refusal: string) => ({ ok: false, refusal });

/** A running workout with one card of three sets, 102.5 × 5 but for `overrides`. */
const withSets = (...overrides: Parameters<typeof makeWorkoutSet>[0][]): MemoryModel =>
  createMemoryModel({
    [Workouts]: [makeWorkout()],
    [WorkoutExercises]: [makeWorkoutExercise()],
    [WorkoutSets]: overrides.map((set, position) =>
      makeWorkoutSet({ id: testUuid(300 + position), position, weight: 102.5, reps: 5, ...set }),
    ),
  });
const finish = (model: MemoryModel) => {
  const row = makeFinishedWorkout();
  model.commit([{ table: Workouts, op: 'upsert', id: row.id, row }]);
};
const numbersOf = (model: MemoryModel) =>
  model.getWorkoutSets([TEST_ID.WorkoutExercise]).map(({ weight, reps }) => [weight, reps]);
type Edit = PayloadOf<typeof COMMAND_KIND.EditWorkoutSet>;
const edit = (at: number, numbers: Omit<Edit, 'id'>) =>
  makeCommand(COMMAND_KIND.EditWorkoutSet, { id: testUuid(300 + at), ...numbers });
const complete = (at: number, doneAt = testIsoAt(60)) =>
  makeCommand(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(300 + at), doneAt });

describe('EditWorkoutSet', () => {
  it('changes the numbers of that set only', () => {
    const model = withSets({}, {}, {});
    const result = model.execute(edit(0, { weight: 112.5 }));
    expect(result.ok && result.changes).toHaveLength(1);
    expect(numbersOf(model)).toEqual([
      [112.5, 5],
      [102.5, 5],
      [102.5, 5],
    ]);
    // No «Отменить» of a number.
    expect(inverseOf(result)).toBeNull();
  });

  it('leaves the empty numbers of the other sets empty', () => {
    const model = withSets({ weight: null }, { weight: null });
    expect(model.execute(edit(0, { weight: 60 })).ok).toBe(true);
    expect(numbersOf(model)).toEqual([
      [60, 5],
      [null, 5],
    ]);
  });

  it('empties that set only', () => {
    const model = withSets({}, {});
    expect(model.execute(edit(0, { reps: null })).ok).toBe(true);
    expect(numbersOf(model)).toEqual([
      [102.5, null],
      [102.5, 5],
    ]);
  });

  it('refuses what the card does not record or not so much of, and an unknown set', () => {
    const model = withSets({}, {});
    expect(model.execute(edit(0, { distance: 3 }))).toEqual(refused('value_not_recorded'));
    expect(model.execute(edit(0, { weight: -5 }))).toEqual(refused('value_not_recorded'));
    // Within the bound of pounds, over that of kilograms.
    expect(model.execute(edit(0, { weight: 1500 }))).toEqual(refused('value_not_recorded'));
    expect(model.execute(edit(9, { reps: 6 }))).toEqual(refused('workout_set_not_found'));
    expect(parseCommand(edit(0, {})).ok).toBe(false);
  });

  it('corrects a done set: it stays done since the same time, and no other set changes', () => {
    const model = withSets({ doneAt: TEST_NOW }, { reps: null }, {});
    const result = model.execute(edit(0, { reps: 4 }));
    expect(result.ok && result.changes).toHaveLength(1);
    expect(model.getWorkoutSets([TEST_ID.WorkoutExercise])).toMatchObject([
      { weight: 102.5, reps: 4, doneAt: TEST_NOW },
      { reps: null, doneAt: null },
      { reps: 5, doneAt: null },
    ]);
  });

  it('never empties a number of a done set, but an added weight, which is then 0', () => {
    const model = withSets({ doneAt: TEST_NOW });
    expect(model.execute(edit(0, { reps: null }))).toEqual(refused('workout_set_incomplete'));
    expect(model.execute(edit(0, { weight: null }))).toEqual(refused('workout_set_incomplete'));
    expect(numbersOf(model)).toEqual([[102.5, 5]]);
    model.commit([
      upsertRow(WorkoutExercises, makeWorkoutExercise({ type: EXERCISE_TYPE.Bodyweight })),
    ]);
    expect(model.execute(edit(0, { weight: null })).ok).toBe(true);
    expect(numbersOf(model)).toEqual([[0, 5]]);
  });
});

describe('CompleteWorkoutSet', () => {
  it('records the time and leaves the numbers and the other sets', () => {
    const model = withSets({ weight: 112.5 }, {});
    const result = model.execute(complete(0));
    expect(result.ok && result.changes).toHaveLength(1);
    expect(model.getWorkoutSets([TEST_ID.WorkoutExercise])).toMatchObject([
      { weight: 112.5, reps: 5, doneAt: '2026-01-05T10:01:00.000Z' },
      { weight: 102.5, reps: 5, doneAt: null },
    ]);
  });

  it('passes its numbers on to the later sets that have none and are not done', () => {
    const model = withSets(
      { weight: null, reps: null },
      { weight: 60, reps: 3 },
      { weight: 90, reps: null },
      { weight: null, reps: 8 },
      { weight: null, reps: null, doneAt: TEST_NOW },
      { weight: null, reps: null },
    );
    const result = model.execute(complete(1));
    expect(result.ok && result.changes).toHaveLength(4);
    expect(numbersOf(model)).toEqual([
      [null, null],
      [60, 3],
      [90, 3],
      [60, 8],
      [null, null],
      [60, 3],
    ]);
    const done = model.getWorkoutSets([TEST_ID.WorkoutExercise]).map(({ doneAt }) => doneAt);
    expect(done).toEqual([null, testIsoAt(60), null, null, TEST_NOW, null]);
  });

  it('of the body’s own weight records an empty added weight as 0, which passes on to none', () => {
    const model = withSets({ weight: null }, { weight: null, reps: null }, { weight: 10 });
    model.commit([
      upsertRow(WorkoutExercises, makeWorkoutExercise({ type: EXERCISE_TYPE.Bodyweight })),
    ]);
    expect(model.execute(complete(0)).ok).toBe(true);
    expect(numbersOf(model)).toEqual([
      [0, 5],
      [null, 5],
      [10, 5],
    ]);
    // A 0 that was entered is a number as any other.
    expect(model.execute(edit(1, { weight: 0, reps: null })).ok).toBe(true);
    expect(model.execute(complete(1))).toEqual(refused('workout_set_incomplete'));
    expect(model.execute(edit(1, { reps: 6 })).ok).toBe(true);
    expect(model.execute(edit(2, { weight: null })).ok).toBe(true);
    expect(model.execute(complete(1)).ok).toBe(true);
    expect(numbersOf(model)).toEqual([
      [0, 5],
      [0, 6],
      [0, 5],
    ]);
  });

  it('is refused while a number is empty, a second time, and in a finished workout', () => {
    const model = withSets({ reps: null }, {}, { weight: null });
    expect(model.execute(complete(0))).toEqual(refused('workout_set_incomplete'));
    expect(model.execute(complete(2))).toEqual(refused('workout_set_incomplete'));
    expect(model.execute(complete(1)).ok).toBe(true);
    expect(model.execute(complete(1, testIsoAt(90)))).toEqual(refused('workout_set_done'));
    expect(model.rows(WorkoutSets)).toMatchObject([
      { doneAt: null },
      { doneAt: testIsoAt(60) },
      { doneAt: null },
    ]);
    finish(model);
    expect(model.execute(complete(0))).toEqual(refused('workout_finished'));
  });
});

/** The ids of the sets by the places they have. */
const placesOf = (model: MemoryModel) =>
  model.getWorkoutSets([TEST_ID.WorkoutExercise]).map(({ id, position }) => [position, id]);
const inPlaces = (...ns: readonly number[]) => ns.map((n, at) => [at, testUuid(300 + n)]);

describe('AddWorkoutSet', () => {
  const addOne = (n = 9, workoutExerciseId: string = TEST_ID.WorkoutExercise) =>
    makeCommand(COMMAND_KIND.AddWorkoutSet, { id: testUuid(300 + n), workoutExerciseId });

  it('puts a set to be done at the end, with the numbers of the last', () => {
    const model = withSets({}, { weight: 90, reps: null, doneAt: TEST_NOW });
    const result = model.execute(addOne());
    expect(result.ok && result.changes).toHaveLength(1);
    expect(placesOf(model)).toEqual(inPlaces(0, 1, 9));
    expect(model.getWorkoutSet(testUuid(309))).toMatchObject({
      weight: 90,
      reps: null,
      doneAt: null,
    });
    expect(inverseOf(result)).toBeNull();
  });

  it('is refused for a card with all the sets it may have', () => {
    const model = withSets(...Array.from({ length: EXERCISE_SETS_MAX - 1 }, () => ({})));
    expect(model.execute(addOne(90)).ok).toBe(true);
    expect(model.execute(addOne(91))).toEqual(refused('workout_sets_full'));
    expect(model.rows(WorkoutSets)).toHaveLength(50);
  });

  it('is refused for a set that is there, an unknown card and a finished workout', () => {
    const model = withSets({});
    expect(model.execute(addOne(0))).toEqual(refused('workout_set_exists'));
    expect(model.execute(addOne(9, testUuid(299)))).toEqual(refused('workout_card_not_found'));
    finish(model);
    expect(model.execute(addOne())).toEqual(refused('workout_finished'));
  });
});

describe('DeleteWorkoutSet', () => {
  const remove = (at: number) =>
    makeCommand(COMMAND_KIND.DeleteWorkoutSet, { id: testUuid(300 + at) });

  it('takes the set out, a done one too, and the later ones close up', () => {
    const model = withSets({}, { doneAt: TEST_NOW }, {}, {});
    const result = model.execute(remove(1));
    expect(result.ok && result.changes).toHaveLength(3);
    expect(placesOf(model)).toEqual(inPlaces(0, 2, 3));
  });

  it.each([0, 1, 2])('is undone exactly, from place %i', (at) => {
    const model = withSets(
      { weight: 60 },
      { weight: 70, reps: 3, doneAt: TEST_NOW },
      { weight: null },
    );
    const { before, result, undoResult, after } = roundTrip(model, remove(at));
    expect([result.ok, undoResult?.ok]).toEqual([true, true]);
    expect(after).toEqual(before);
  });

  it('is undone among the sets there are by then', () => {
    const model = withSets({}, {}, {});
    const [first, last] = [remove(0), remove(2)].map((command) =>
      inverseOf(model.execute(command)),
    );
    if (!first || !last) throw new Error('no inverse');
    // Its place was the third of three, and now there is one.
    expect(model.execute(last).ok).toBe(true);
    expect(placesOf(model)).toEqual(inPlaces(1, 2));
    expect(model.execute(first).ok).toBe(true);
    expect(placesOf(model)).toEqual(inPlaces(0, 1, 2));
  });

  it('is refused for the only set, an unknown one and in a finished workout', () => {
    const only = withSets({});
    expect(only.execute(remove(0))).toEqual(refused('workout_set_only'));
    expect(only.execute(remove(9))).toEqual(refused('workout_set_not_found'));
    const model = withSets({}, {});
    finish(model);
    expect(model.execute(remove(0))).toEqual(refused('workout_finished'));
  });

  it('is not undone twice, over the most sets, and once the card or the workout is gone', () => {
    const undone = (after: (model: MemoryModel) => void) => {
      const model = withSets(...Array.from({ length: EXERCISE_SETS_MAX }, () => ({})));
      const undo = inverseOf(model.execute(remove(3)));
      if (undo === null) throw new Error('no inverse');
      after(model);
      return { first: model.execute(undo), second: model.execute(undo) };
    };
    const { first, second } = undone(() => undefined);
    expect([first.ok, second]).toEqual([true, refused('workout_set_exists')]);
    const addOne = makeCommand(COMMAND_KIND.AddWorkoutSet, {
      id: testUuid(390),
      workoutExerciseId: TEST_ID.WorkoutExercise,
    });
    expect(undone((model) => model.execute(addOne)).first).toEqual(refused('workout_sets_full'));
    expect(undone(finish).first).toEqual(refused('workout_finished'));
    const noCard = (model: MemoryModel) => {
      model.commit([deleteRow(WorkoutExercises, TEST_ID.WorkoutExercise)]);
    };
    expect(undone(noCard).first).toEqual(refused('workout_card_not_found'));
  });
});
