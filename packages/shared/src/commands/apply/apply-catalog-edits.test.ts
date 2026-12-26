import { describe, expect, it } from 'vitest';

import { newSet } from '../../exercise/set-editor';
import { formatMessage } from '../../i18n/format';
import { NO_CATALOG_EDITS } from '../../model/exercise-edits';
import { EXERCISE_NAME_MAX_LENGTH, EXERCISE_SETS_MAX } from '../../model/exercise-constants';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  DEADLIFT,
  JUMP_ROPE,
  makeArchivedGroup,
  makeCatalog,
  makeCommand,
  makeExerciseEdits,
  makeExerciseEditSet,
  makeOwnGroup,
  makeSettings,
  type MemorySeed,
  roundTrip,
  SQUAT,
  TEST_ID,
  testUuid,
} from '../../testing';
import { parseCommand, type PayloadOf } from '../command';
import { describeCommand } from '../describe/describe-command';
import { COMMAND_KIND } from '../vocabulary';

const EDITS = TABLE_NAME.ExerciseEdits;
const SETS = TABLE_NAME.ExerciseEditSets;
const CATALOG = makeCatalog(1, SQUAT, DEADLIFT, JUMP_ROPE);
const FIRST = TEST_ID.ExerciseEditSet;
const SECOND = testUuid(91);

type Edits = PayloadOf<typeof COMMAND_KIND.SaveCatalogExercise>;
const edits = (values: Partial<Edits>): Edits => ({
  id: TEST_ID.ExerciseEdits,
  exerciseSlug: 'squat',
  ...NO_CATALOG_EDITS,
  sets: [],
  ...values,
});
const save = (values: Partial<Edits>) =>
  makeCommand(COMMAND_KIND.SaveCatalogExercise, edits(values));
const reset = makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' });
const modelOf = (seed: MemorySeed = {}) => createMemoryModel(seed, CATALOG);

describe('SaveCatalogExercise', () => {
  it('makes the row and its sets, with no workouts and nothing to undo', () => {
    const model = modelOf();
    const sets = [{ ...newSet(SECOND), reps: 8 }, newSet(FIRST)];
    const result = model.execute(save({ name: 'Приседания', sets }));
    expect(result.ok && result.inverse).toBeUndefined();
    expect(model.rows(EDITS)).toMatchObject([makeExerciseEdits({ name: 'Приседания' })]);
    expect(model.getExerciseEditSets(TEST_ID.ExerciseEdits)).toMatchObject([
      makeExerciseEditSet({ id: SECOND, position: 0, reps: 8 }),
      makeExerciseEditSet({ id: FIRST, position: 1 }),
    ]);
  });

  it('writes over the row there is: its id stays, a set that is gone goes', () => {
    const row = makeExerciseEdits({ id: testUuid(81), note: 'Пояс' });
    const model = modelOf({
      [EDITS]: [row],
      [SETS]: [
        makeExerciseEditSet({ editsId: row.id }),
        makeExerciseEditSet({ id: SECOND, editsId: row.id, position: 1 }),
      ],
    });
    model.execute(save({ restSec: 60, sets: [{ ...newSet(SECOND), reps: 3 }] }));
    expect(model.rows(EDITS)).toMatchObject([makeExerciseEdits({ id: row.id, restSec: 60 })]);
    expect(model.rows(SETS)).toMatchObject([{ id: SECOND, editsId: row.id, position: 0, reps: 3 }]);
  });

  it('without an edit makes no row, and takes away the one there is with its sets', () => {
    const model = modelOf();
    expect(model.execute(save({}))).toEqual({ ok: true, changes: [] });
    expect(model.rows(EDITS)).toEqual([]);
    model.execute(save({ note: 'Пояс', sets: [{ ...newSet(FIRST), reps: 3 }] }));
    expect(model.execute(save({})).ok).toBe(true);
    expect([model.rows(EDITS), model.rows(SETS)]).toEqual([[], []]);
  });

  it('refuses an exercise the catalog has not', () => {
    const unknown = save({ exerciseSlug: 'flying', note: 'х' });
    expect(modelOf().execute(unknown)).toEqual({
      ok: false,
      refusal: 'catalog_exercise_not_found',
    });
  });

  it.each<[string, Partial<Edits>]>([
    ['a time in weight × reps', { sets: [{ ...newSet(FIRST), timeSec: 60 }] }],
    ['cardio that records nothing', { type: 'cardio' }],
    [
      'an added weight over its bound',
      { type: 'bodyweight', sets: [{ ...newSet(FIRST), weight: 301, weightUnit: 'kg' }] },
    ],
  ])('refuses %s, by what the catalog says', (_name, values) => {
    expect(modelOf().execute(save(values))).toEqual({
      ok: false,
      refusal: 'invalid_payload',
    });
  });

  it.each([
    ['there is not', {}, 'group_not_found'],
    [
      'is in the archive',
      {
        [TABLE_NAME.OwnGroups]: [makeOwnGroup()],
        [TABLE_NAME.ArchivedGroups]: [makeArchivedGroup()],
      },
      'group_archived',
    ],
  ])('refuses a group that %s, under a type without groups too', (_name, seed, refusal) => {
    const cardio = { type: 'cardio', recordsTime: true, changesCardioFields: true } as const;
    const inGroup = { ownGroupId: TEST_ID.OwnGroup, changesGroup: true };
    expect(modelOf(seed).execute(save({ ...cardio, ...inGroup }))).toEqual({
      ok: false,
      refusal,
    });
    expect(modelOf(seed).execute(save(cardio)).ok).toBe(true);
  });

  it.each<[string, Partial<Edits>, string]>([
    ['a name over the limit', { name: 'я'.repeat(EXERCISE_NAME_MAX_LENGTH + 1) }, 'name'],
    ['a group that is not said to be edited', { muscleGroup: 'chest' }, 'changesGroup'],
    ['a step that is not offered', { weightStep: 3, weightStepUnit: 'kg' }, 'weightStep'],
    ['a set twice', { sets: [newSet(FIRST), newSet(FIRST)] }, 'sets.1.id'],
  ])('refuses %s', (_name, values, field) => {
    const parsed = parseCommand(save(values));
    expect(parsed.ok ? [] : parsed.issues.map(({ path }) => path)).toEqual([`payload.${field}`]);
    expect(parseCommand(save({ name: 'я'.repeat(EXERCISE_NAME_MAX_LENGTH) })).ok).toBe(true);
  });
});

describe('ResetCatalogExercise', () => {
  const row = makeExerciseEdits({
    name: 'Приседания',
    muscleGroup: 'glutes',
    changesGroup: true,
    changesEquipment: true,
    ownEquipment: 'Смит',
    restSec: 0,
    note: 'Пояс',
  });
  const other = makeExerciseEdits({ id: testUuid(82), exerciseSlug: 'deadlift', note: 'Лямки' });
  const seed = {
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [EDITS]: [row, other],
    [SETS]: [
      makeExerciseEditSet({ reps: 5 }),
      makeExerciseEditSet({
        id: SECOND,
        position: 1,
        weight: 101,
        weightUnit: 'lb',
        isCustomized: true,
      }),
    ],
  };

  it('leaves no row of the edits nor of the sets, and the other exercises as they are', () => {
    const model = modelOf(seed);
    model.execute(reset);
    expect(model.rows(EDITS)).toEqual([other]);
    expect(model.rows(SETS)).toEqual([]);
  });

  it('is undone to the same rows, sets included', () => {
    const { before, result, undoResult, after } = roundTrip(modelOf(seed), reset);
    expect(result.ok).toBe(true);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
  });

  it('is undone to the rows a form could not save: a set too many, and two at one place', () => {
    const sets = Array.from({ length: EXERCISE_SETS_MAX + 1 }, (_, n) =>
      makeExerciseEditSet({ id: testUuid(400 + n), position: Math.min(n, EXERCISE_SETS_MAX - 1) }),
    );
    const { before, result, undoResult, after } = roundTrip(
      modelOf({ [EDITS]: [row], [SETS]: sets }),
      reset,
    );
    expect(result.ok && parseCommand({ ...reset, ...result.inverse }).ok).toBe(true);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
  });

  it('is undone whatever the catalog says: no form is checked, only that the exercise is there', () => {
    // Not a change a catalog makes: a published entry keeps its type (decisions/data-model.md). It is
    // the one under which a save of the same edits is refused.
    const model = createMemoryModel(seed, makeCatalog(2, { ...JUMP_ROPE, slug: 'squat' }));
    const saved = save({
      name: 'Приседания',
      sets: [{ ...newSet(SECOND), weight: 101, weightUnit: 'lb' }],
    });
    expect(model.execute(saved)).toEqual({ ok: false, refusal: 'invalid_payload' });
    const { before, after } = roundTrip(model, reset);
    expect(after).toEqual(before);
  });

  it('says the name of the catalog in the language of the app', () => {
    const model = modelOf(seed);
    const said = describeCommand(reset, model);
    expect(said?.ok === true && formatMessage('ru', said.message)).toBe('Как в каталоге: Присед');
    const english = modelOf({
      ...seed,
      [TABLE_NAME.UserSettings]: [makeSettings({ locale: 'en' })],
    });
    const inEnglish = describeCommand(reset, english);
    expect(inEnglish?.ok === true && formatMessage('en', inEnglish.message)).toBe(
      'As in the catalog: Squat',
    );
  });

  it.each([
    ['without a row', {}],
    ['reset before', { [EDITS]: [makeExerciseEdits()] }],
  ])('refuses an exercise %s: there is nothing to reset', (_name, nothing) => {
    expect(modelOf(nothing).execute(reset)).toEqual({
      ok: false,
      refusal: 'nothing_edited',
    });
  });
});
