import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import { EXERCISE_SETS_MAX } from '../../model/exercise-constants';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  fixedClock,
  inverseOf,
  makeCommand,
  makeExercise,
  makeExerciseForm,
  makeExerciseSet,
  roundTrip,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '../../testing';
import { parseCommand } from '../command';
import { describeCommand } from '../describe/describe-command';
import { COMMAND_KIND } from '../vocabulary';

const clock = fixedClock();
const EXERCISES = TABLE_NAME.Exercises;
const SETS = TABLE_NAME.ExerciseSets;
const OTHER = testUuid(61);
const remove = makeCommand(COMMAND_KIND.DeleteExercise, { id: TEST_ID.Exercise });

const PRESS = makeExercise({
  name: 'Жим в Смите',
  muscleGroup: 'chest',
  ownEquipment: 'Смит',
  usesOwnEquipment: true,
  ownWeightStep: 7.5,
  usesOwnWeightStep: true,
  weightStepUnit: 'kg',
  restSec: 0,
  note: 'Лавка на 3',
});
// The ids do not follow the positions.
const PRESS_SETS = [
  makeExerciseSet({ id: testUuid(75), reps: 8, weight: 60, weightUnit: 'kg' }),
  makeExerciseSet({ id: testUuid(71), position: 1, reps: 5, weight: 101, weightUnit: 'lb' }),
];
const OTHERS = {
  exercise: makeExercise({ id: OTHER }),
  set: makeExerciseSet({ id: testUuid(79), exerciseId: OTHER }),
};
const modelOf = (sets = PRESS_SETS) =>
  createMemoryModel({
    [EXERCISES]: [PRESS, OTHERS.exercise],
    [SETS]: [...sets, OTHERS.set],
  });

describe('DeleteExercise', () => {
  it('takes the exercise away with every set of it, and nothing of another', () => {
    const model = modelOf();
    const result = model.execute(remove, clock);
    expect(result.ok && result.changes.map(({ table, op, id }) => [table, op, id])).toEqual([
      ['exercise_sets', 'delete', testUuid(75)],
      ['exercise_sets', 'delete', testUuid(71)],
      ['exercises', 'delete', TEST_ID.Exercise],
    ]);
    expect(model.rows(EXERCISES)).toEqual([OTHERS.exercise]);
    expect(model.rows(SETS)).toEqual([OTHERS.set]);
  });

  it('names the exercise it takes away', () => {
    const said = describeCommand(remove, modelOf());
    expect(said?.ok === true && formatMessage('ru', said.message)).toBe('Удалено: Жим в Смите');
  });

  it('is undone to the same rows, sets and their order included', () => {
    const { before, undoResult, after } = roundTrip(modelOf(), remove, clock);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
  });

  // What «Убрать» can leave on a phone (decisions/offline.md, "The user decides about a refusal").
  it.each([
    [
      'more sets than a form saves',
      Array.from({ length: EXERCISE_SETS_MAX + 1 }, (_, n) =>
        // The set over the most has no place of its own.
        makeExerciseSet({ id: testUuid(300 + n), position: Math.min(n, EXERCISE_SETS_MAX - 1) }),
      ),
    ],
    [
      'two sets at one place',
      [makeExerciseSet({ id: testUuid(71) }), makeExerciseSet({ id: testUuid(72) })],
    ],
    ['a set of another type', [makeExerciseSet({ timeSec: 60 })]],
    ['no set', []],
  ])('is undone to the same rows with %s', (_name, sets) => {
    const model = modelOf(sets);
    const undo = inverseOf(model.execute(remove, clock), {
      commandId: testUuid(900),
      clientTs: TEST_NOW,
    });
    // As the phone runs it: checked first, then applied.
    const parsed = parseCommand(undo);
    expect(parsed.ok && model.execute(parsed.command, clock).ok).toBe(true);
    expect(model.rows(EXERCISES)).toHaveLength(2);
    expect(model.getExercise(TEST_ID.Exercise)).toMatchObject(PRESS);
    expect(model.getExerciseSets(TEST_ID.Exercise)).toMatchObject(sets);
  });

  it('refuses an exercise that is not there', () => {
    const model = createMemoryModel({ [EXERCISES]: [OTHERS.exercise] });
    const refused = { ok: false, refusal: 'exercise_not_found' };
    expect(model.execute(remove, clock)).toEqual(refused);
    expect(describeCommand(remove, model)).toEqual(refused);
  });
});

describe('RestoreExercise', () => {
  it('refuses an exercise that is there, and values no table holds', () => {
    const { sets, ...exercise } = makeExerciseForm();
    const stored = { ...exercise, sets: sets.map((set, position) => ({ ...set, position })) };
    const restore = makeCommand(COMMAND_KIND.RestoreExercise, stored);
    expect(modelOf().execute(restore, clock)).toEqual({ ok: false, refusal: 'exercise_exists' });
    const unitless = stored.sets.map((set) => ({ ...set, weight: 60, weightUnit: null }));
    expect(parseCommand({ ...restore, payload: { ...stored, sets: unitless } }).ok).toBe(false);
  });
});
