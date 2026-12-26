import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import { namedExerciseOf } from '../../model/named-exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  inverseOf,
  makeArchivedExercise,
  makeCatalog,
  makeCommand,
  makeExercise,
  makeFinishedWorkout,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  type MemorySeed,
  roundTrip,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '../../testing';
import { parseCommand } from '../command';
import { describeCommand } from '../describe/describe-command';
import { COMMAND_KIND } from '../vocabulary';
import { ROW_CHANGE_OP } from './row-change';

const { Workouts, WorkoutExercises, WorkoutSets, Exercises } = TABLE_NAME;
const refused = (refusal: string) => ({ ok: false, refusal });
const SQUAT_CARD = namedExerciseOf(SQUAT.slug, false);

const finish = (finishedAt = testIsoAt(3_600)) =>
  makeCommand(COMMAND_KIND.FinishWorkout, { id: TEST_ID.Workout, finishedAt });
const cancel = makeCommand(COMMAND_KIND.CancelWorkout, { id: TEST_ID.Workout });

const cardId = (place: number): string => testUuid(210 + place);
const setId = (place: number, at: number): string => testUuid(300 + place * 10 + at);

/** The running workout with a card for each list, of the squat but for the one at place 1: its sets are done or not. */
const workoutOf = (cards: readonly (readonly boolean[])[], seed: MemorySeed = {}) =>
  createMemoryModel(
    {
      [Exercises]: [makeExercise()],
      [Workouts]: [makeWorkout()],
      [WorkoutExercises]: cards.map((_, position) =>
        makeWorkoutExercise({
          id: cardId(position),
          position,
          ...(position === 1 ? {} : SQUAT_CARD),
        }),
      ),
      [WorkoutSets]: cards.flatMap((sets, place) =>
        sets.map((done, position) =>
          makeWorkoutSet({
            id: setId(place, position),
            workoutExerciseId: cardId(place),
            position,
            weight: 60 + position,
            reps: 8,
            doneAt: done ? testIsoAt(position) : null,
          }),
        ),
      ),
      ...seed,
    },
    makeCatalog(1, SQUAT),
  );
const NOTHING_DONE = [[false, false], [false]];

describe('FinishWorkout', () => {
  it('keeps what was begun with the sets that were not done, and nothing of the rest', () => {
    const model = workoutOf([[false], [true, false, false], [false, false], [true]]);
    const result = model.execute(finish());
    expect(result).toMatchObject({ ok: true });
    expect(result).not.toHaveProperty('inverse');
    expect(result).not.toHaveProperty('problem');
    expect(model.rows(Workouts)).toEqual([
      {
        id: TEST_ID.Workout,
        state: 'finished',
        startedAt: TEST_NOW,
        finishedAt: '2026-01-05T11:00:00.000Z',
        localDay: '2026-01-05',
      },
    ]);
    const cards = model.getWorkoutExercises(TEST_ID.Workout);
    expect(cards.map(({ id, position }) => [id, position])).toEqual([
      [cardId(1), 0],
      [cardId(3), 1],
    ]);
    const sets = model.getWorkoutSets([cardId(1), cardId(3)]);
    expect(sets.map(({ id, doneAt }) => [id, doneAt])).toEqual([
      [setId(1, 0), testIsoAt(0)],
      [setId(3, 0), testIsoAt(0)],
      [setId(1, 1), null],
      [setId(1, 2), null],
    ]);
    expect(model.rows(WorkoutSets)).toHaveLength(4);
  });

  it('leaves the day of the start, whatever day it ends on', () => {
    const start = { startedAt: '2026-01-05T20:50:00.000Z', localDay: '2026-01-05' };
    const model = workoutOf([[true]], { [Workouts]: [makeWorkout(start)] });
    expect(model.execute(finish('2026-01-05T21:40:00.000Z')).ok).toBe(true);
    expect(model.rows(Workouts)).toMatchObject([{ ...start, state: 'finished' }]);
  });

  it.each([
    ['at the start', 0, '2026-01-05T10:00:00.000Z', undefined],
    ['before it, by a clock that was set back', -1, null, 'end_before_start'],
  ])('a tap %s', (_name, seconds, finishedAt, problem) => {
    const model = workoutOf([[true]]);
    const result = model.execute(finish(testIsoAt(seconds)));
    expect(result.ok && result.problem).toBe(problem);
    expect(model.rows(Workouts)).toMatchObject([
      { state: 'finished', startedAt: TEST_NOW, finishedAt },
    ]);
    expect(model.getRunningWorkout()).toBeNull();
  });

  it.each([
    ['nothing is done', NOTHING_DONE],
    ['there is no exercise', []],
  ])('is refused while %s', (_name, cards) => {
    const model = workoutOf(cards);
    const before = model.domainState();
    expect(model.execute(finish())).toEqual(refused('workout_nothing_done'));
    expect(model.domainState()).toEqual(before);
  });

  it('is refused twice, and of a workout there is not', () => {
    const model = workoutOf([[true]]);
    expect(model.execute(finish()).ok).toBe(true);
    const before = model.domainState();
    expect(model.execute(finish(testIsoAt(7_200)))).toEqual(refused('workout_finished'));
    expect(model.execute(cancel)).toEqual(refused('workout_finished'));
    expect(model.domainState()).toEqual(before);
    expect(createMemoryModel().execute(finish())).toEqual(refused('workout_not_found'));
  });
});

describe('CancelWorkout', () => {
  it.each([
    ['with exercises', NOTHING_DONE],
    ['an empty one', []],
  ])('%s leaves nothing of it, and «Отменить» gives the same rows', (_name, cards) => {
    const model = workoutOf(cards);
    const { before, undoResult, after } = roundTrip(model, cancel);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
    expect(model.execute(cancel).ok).toBe(true);
    for (const table of [Workouts, WorkoutExercises, WorkoutSets]) {
      expect(model.rows(table)).toEqual([]);
    }
    expect(model.rows(Exercises)).toHaveLength(1);
  });

  it('is said', () => {
    const said = describeCommand(cancel, workoutOf([]));
    expect(said?.ok === true && formatMessage('ru', said.message)).toBe('Тренировка отменена');
  });

  it('is refused once a set is done, and of a workout there is not', () => {
    const model = workoutOf([[false], [false, true]]);
    const before = model.domainState();
    expect(model.execute(cancel)).toEqual(refused('workout_set_done'));
    expect(model.domainState()).toEqual(before);
    expect(createMemoryModel().execute(cancel)).toEqual(refused('workout_not_found'));
  });
});

describe('the «Отменить» of a cancelled workout', () => {
  /** A cancelled workout, and what brings it back, read as the phone reads it. */
  const cancelled = () => {
    const model = workoutOf(NOTHING_DONE);
    const parsed = parseCommand(inverseOf(model.execute(cancel)));
    if (!parsed.ok) throw new Error('no «Отменить»');
    return { model, undo: parsed.command };
  };

  it('is refused while another one runs, and nothing of that one is lost', () => {
    const { model, undo } = cancelled();
    const start = { id: testUuid(299), startedAt: testIsoAt(60), localDay: '2026-01-05' };
    expect(model.execute(makeCommand(COMMAND_KIND.StartWorkout, start)).ok).toBe(true);
    const before = model.domainState();
    expect(model.execute(undo)).toEqual(refused('active_workout_exists'));
    expect(model.domainState()).toEqual(before);
  });

  it('works beside the history, and once only', () => {
    const { model, undo } = cancelled();
    const row = makeFinishedWorkout({ id: testUuid(299) });
    model.commit([{ table: Workouts, op: ROW_CHANGE_OP.Insert, id: row.id, row }]);
    expect(model.execute(undo).ok).toBe(true);
    expect(model.execute(undo)).toEqual(refused('workout_exists'));
    expect(model.rows(WorkoutSets)).toHaveLength(3);
  });

  it('brings an exercise back that went to the archive since, and refuses one that was deleted', () => {
    const { model, undo } = cancelled();
    const row = makeArchivedExercise({ ...namedExerciseOf(TEST_ID.Exercise, true) });
    model.commit([
      { table: TABLE_NAME.ArchivedExercises, op: ROW_CHANGE_OP.Insert, id: row.id, row },
    ]);
    expect(model.execute(undo).ok).toBe(true);
    expect(model.getWorkoutExercises(TEST_ID.Workout)).toHaveLength(2);

    const other = cancelled();
    const remove = makeCommand(COMMAND_KIND.DeleteExercise, { id: TEST_ID.Exercise });
    expect(other.model.execute(remove).ok).toBe(true);
    const before = other.model.domainState();
    expect(other.model.execute(other.undo)).toEqual(refused('exercise_not_found'));
    expect(other.model.domainState()).toEqual(before);
  });

  it.each([
    ['cards of another workout', { id: testUuid(299) }],
    ['a workout of the history', { state: 'finished', finishedAt: testIsoAt(60) }],
  ])('takes no %s', (_name, changed) => {
    const { undo } = cancelled();
    expect(parseCommand(undo).ok).toBe(true);
    const payload = { ...undo.payload, ...changed };
    expect(parseCommand({ ...undo, payload }).ok).toBe(false);
  });
});
