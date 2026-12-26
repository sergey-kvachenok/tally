import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import { EXERCISE_SETS_MAX } from '../../model/exercise-constants';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  inverseOf,
  makeCommand,
  makeExercise,
  makeExerciseForm,
  makeExerciseSet,
  makeFinishedWorkout,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  roundTrip,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '../../testing';
import { parseCommand } from '../command';
import { describeCommand } from '../describe/describe-command';
import { COMMAND_KIND } from '../vocabulary';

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
    const result = model.execute(remove);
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
    const { before, undoResult, after } = roundTrip(modelOf(), remove);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
  });

  // Rows a form would refuse are brought back all the same (decisions/commands.md, "An own exercise is
  // deleted with its sets by one command").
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
    const undo = inverseOf(model.execute(remove));
    // As the phone runs it: checked first, then applied.
    const parsed = parseCommand(undo);
    expect(parsed.ok && model.execute(parsed.command).ok).toBe(true);
    expect(model.rows(EXERCISES)).toHaveLength(2);
    expect(model.getExercise(TEST_ID.Exercise)).toMatchObject(PRESS);
    expect(model.getExerciseSets(TEST_ID.Exercise)).toMatchObject(sets);
  });

  it('refuses an exercise that is not there', () => {
    const model = createMemoryModel({ [EXERCISES]: [OTHERS.exercise] });
    const refused = { ok: false, refusal: 'exercise_not_found' };
    expect(model.execute(remove)).toEqual(refused);
    expect(describeCommand(remove, model)).toEqual(refused);
  });
});

// Requirements 4.7: with the exercise go its cards in the running workout, done sets too.
describe('DeleteExercise of an exercise in the running workout', () => {
  const cardAt = (position: number, exerciseId: string) =>
    makeWorkoutExercise({ id: testUuid(210 + position), position, exerciseId });
  const setsOf = (position: number, ...doneAt: (string | null)[]) =>
    doneAt.map((done, at) =>
      makeWorkoutSet({
        id: testUuid(220 + 10 * position + at),
        workoutExerciseId: testUuid(210 + position),
        position: at,
        weight: 60,
        reps: 8,
        doneAt: done,
      }),
    );
  // The exercise stands in the workout twice, around and between the others.
  const workout = () =>
    createMemoryModel({
      [EXERCISES]: [PRESS, OTHERS.exercise],
      [SETS]: [...PRESS_SETS, OTHERS.set],
      [TABLE_NAME.Workouts]: [makeWorkout()],
      [TABLE_NAME.WorkoutExercises]: [
        cardAt(0, TEST_ID.Exercise),
        cardAt(1, OTHER),
        cardAt(2, TEST_ID.Exercise),
        cardAt(3, OTHER),
      ],
      [TABLE_NAME.WorkoutSets]: [
        ...setsOf(0, TEST_NOW, null),
        ...setsOf(1, null),
        ...setsOf(2, null),
        ...setsOf(3, TEST_NOW),
      ],
    });

  it('takes its cards and their sets, and the others close up', () => {
    const model = workout();
    expect(model.execute(remove).ok).toBe(true);
    expect(
      model.getWorkoutExercises(TEST_ID.Workout).map(({ id, position }) => [id, position]),
    ).toEqual([
      [testUuid(211), 0],
      [testUuid(213), 1],
    ]);
    expect(
      model
        .rows(TABLE_NAME.WorkoutSets)
        .map(({ id }) => id)
        .sort(),
    ).toEqual([testUuid(230), testUuid(250)]);
  });

  it('is undone to the same rows, done sets and places included', () => {
    const { before, undoResult, after } = roundTrip(workout(), remove);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
  });

  it('from between two others goes and comes back to the same rows', () => {
    const middle = createMemoryModel({
      [EXERCISES]: [PRESS, OTHERS.exercise],
      [TABLE_NAME.Workouts]: [makeWorkout()],
      [TABLE_NAME.WorkoutExercises]: [
        cardAt(0, OTHER),
        cardAt(1, TEST_ID.Exercise),
        cardAt(2, OTHER),
      ],
      [TABLE_NAME.WorkoutSets]: [
        ...setsOf(0, null),
        ...setsOf(1, TEST_NOW, TEST_NOW, null),
        ...setsOf(2, null),
      ],
    });
    const { before, undoResult, after } = roundTrip(middle, remove);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
    expect(middle.execute(remove).ok).toBe(true);
    expect(middle.rows(TABLE_NAME.WorkoutExercises)).toEqual([
      cardAt(0, OTHER),
      { ...cardAt(2, OTHER), position: 1 },
    ]);
    expect(middle.rows(TABLE_NAME.WorkoutSets)).toEqual([...setsOf(0, null), ...setsOf(2, null)]);
  });

  it('is undone among cards that were added meanwhile', () => {
    const model = workout();
    const undo = inverseOf(model.execute(remove));
    const added = makeWorkoutExercise({ id: testUuid(290), position: 2, exerciseId: OTHER });
    model.commit([
      {
        table: TABLE_NAME.WorkoutExercises,
        op: 'upsert',
        id: added.id,
        row: added,
      },
    ]);
    const parsed = parseCommand(undo);
    expect(parsed.ok && model.execute(parsed.command).ok).toBe(true);
    expect(
      model.getWorkoutExercises(TEST_ID.Workout).map(({ id, position }) => [id, position]),
    ).toEqual([
      [testUuid(210), 0],
      [testUuid(211), 1],
      [testUuid(212), 2],
      [testUuid(213), 3],
      [testUuid(290), 4],
    ]);
  });

  // Requirements 4.7: what is in the history is archived.
  it('is refused once a finished workout has it, and what runs keeps its cards', () => {
    const history = makeFinishedWorkout({ id: testUuid(299) });
    const card = { workoutId: history.id, position: 0, exerciseId: TEST_ID.Exercise };
    const model = workout();
    model.commit([
      { table: TABLE_NAME.Workouts, op: 'insert', id: history.id, row: history },
      {
        table: TABLE_NAME.WorkoutExercises,
        op: 'insert',
        id: testUuid(298),
        row: makeWorkoutExercise({ id: testUuid(298), ...card }),
      },
    ]);
    const before = model.domainState();
    expect(model.execute(remove)).toEqual({ ok: false, refusal: 'exercise_has_history' });
    expect(model.domainState()).toEqual(before);
    // Of the other one only the running workout has cards.
    expect(model.execute(makeCommand(COMMAND_KIND.DeleteExercise, { id: OTHER })).ok).toBe(true);
  });

  it.each([
    ['finished', true],
    ['cancelled', false],
  ])(
    'is not undone once the workout it stood in was %s, and nothing changes',
    (_name, isFinished) => {
      const model = createMemoryModel({
        [EXERCISES]: [PRESS, OTHERS.exercise],
        [TABLE_NAME.Workouts]: [makeWorkout()],
        [TABLE_NAME.WorkoutExercises]: [cardAt(0, TEST_ID.Exercise), cardAt(1, OTHER)],
        [TABLE_NAME.WorkoutSets]: [...setsOf(0, null), ...setsOf(1, isFinished ? TEST_NOW : null)],
      });
      const undo = inverseOf(model.execute(remove));
      const id = TEST_ID.Workout;
      const end = isFinished
        ? makeCommand(COMMAND_KIND.FinishWorkout, { id, finishedAt: TEST_NOW })
        : makeCommand(COMMAND_KIND.CancelWorkout, { id });
      expect(model.execute(end).ok).toBe(true);
      const before = model.domainState();
      if (undo === null) throw new Error('no inverse');
      expect(model.execute(undo)).toEqual({ ok: false, refusal: 'workout_not_found' });
      expect(model.domainState()).toEqual(before);
    },
  );

  it('of one that stood in no workout is undone though a workout ended since', () => {
    const model = createMemoryModel({
      [EXERCISES]: [PRESS],
      [SETS]: PRESS_SETS,
      [TABLE_NAME.Workouts]: [makeWorkout()],
    });
    const undo = inverseOf(model.execute(remove));
    const end = makeCommand(COMMAND_KIND.CancelWorkout, { id: TEST_ID.Workout });
    expect(model.execute(end).ok).toBe(true);
    if (undo === null) throw new Error('no inverse');
    expect(model.execute(undo).ok).toBe(true);
    expect(model.rows(SETS)).toHaveLength(2);
  });

  it('is not undone into another workout', () => {
    const undo = inverseOf(workout().execute(remove));
    const model = createMemoryModel({
      [TABLE_NAME.Workouts]: [makeWorkout({ id: testUuid(299) })],
    });
    if (undo === null) throw new Error('no inverse');
    expect(model.execute(undo)).toEqual({ ok: false, refusal: 'workout_not_found' });
  });
});

describe('RestoreExercise', () => {
  it('refuses an exercise that is there, and values no table holds', () => {
    const { sets, ...exercise } = makeExerciseForm();
    const stored = {
      ...exercise,
      sets: sets.map((set, position) => ({ ...set, position })),
      cards: [],
    };
    const restore = makeCommand(COMMAND_KIND.RestoreExercise, stored);
    expect(modelOf().execute(restore)).toEqual({ ok: false, refusal: 'exercise_exists' });
    const unitless = stored.sets.map((set) => ({ ...set, weight: 60, weightUnit: null }));
    expect(parseCommand({ ...restore, payload: { ...stored, sets: unitless } }).ok).toBe(false);
  });
});
