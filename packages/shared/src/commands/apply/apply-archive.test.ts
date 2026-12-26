import { describe, expect, it } from 'vitest';

import { EMPTY_SET_VALUES } from '../../exercise/set-editor';
import { formatMessage } from '../../i18n/format';
import { LOCALE, type Locale } from '../../model/constants';
import { type CatalogEdits, NO_CATALOG_EDITS } from '../../model/exercise-edits';
import { type NamedExercise, namedExerciseOf } from '../../model/named-exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  DEADLIFT,
  makeArchivedExercise,
  makeArchivedGroup,
  makeCatalog,
  makeCommand,
  makeExercise,
  makeExerciseEdits,
  makeExerciseEditSet,
  makeExerciseForm,
  makeExerciseSet,
  makeOwnGroup,
  makeSettings,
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
import { ROW_CHANGE_OP, type RowWrite } from './row-change';
import { upsertRow } from './row-change-builders';

const ARCHIVED = TABLE_NAME.ArchivedExercises;
const EDITS = TABLE_NAME.ExerciseEdits;
const SETS = TABLE_NAME.ExerciseEditSets;
const GROUPS = TABLE_NAME.ArchivedGroups;
const CATALOG = makeCatalog(1, SQUAT, DEADLIFT);

/** The id the first row of edits gets on the way out of the archive. */
const EDITS_ID = testUuid(85);
const archiveOf = (exercise: NamedExercise) =>
  makeCommand(COMMAND_KIND.ArchiveExercise, {
    id: TEST_ID.ArchivedExercise,
    ...exercise,
    editsId: EDITS_ID,
  });
const unarchiveOf = (exercise: NamedExercise) =>
  makeCommand(COMMAND_KIND.UnarchiveExercise, { ...exercise, editsId: EDITS_ID });
const archive = (slug = 'squat') => archiveOf(namedExerciseOf(slug, false));
const unarchive = (slug = 'squat') => unarchiveOf(namedExerciseOf(slug, false));
const modelOf = (seed: MemorySeed = {}) => createMemoryModel(seed, CATALOG);
const EDITED = {
  [EDITS]: [makeExerciseEdits({ name: 'Приседания' })],
  [SETS]: [makeExerciseEditSet({ reps: 5 })],
};

describe('ArchiveExercise', () => {
  it('writes the row that says so and none of the edits', () => {
    const model = modelOf();
    model.execute(archive());
    expect(model.rows(ARCHIVED)).toMatchObject([
      { id: TEST_ID.ArchivedExercise, exerciseSlug: 'squat' },
    ]);
    expect(model.rows(EDITS)).toEqual([]);
  });

  it.each([
    ['an edited exercise', EDITED],
    ['an exercise without edits', {}],
  ])('of %s is undone to the same rows; the edits are never touched', (_name, seed) => {
    const model = modelOf(seed);
    const edits = [model.rows(EDITS), model.rows(SETS)];
    const { before, result, undoResult, after } = roundTrip(model, archive());
    expect(result.ok && result.changes).toHaveLength(1);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
    expect([model.rows(EDITS), model.rows(SETS)]).toEqual(edits);
  });

  // Requirements 4.9: the archive only hides it from the library.
  it('leaves the running workout as it is, and its sets are done as before', () => {
    const model = modelOf({
      [TABLE_NAME.Workouts]: [makeWorkout()],
      [TABLE_NAME.WorkoutExercises]: [
        makeWorkoutExercise({ exerciseSlug: 'squat', exerciseId: null }),
      ],
      [TABLE_NAME.WorkoutSets]: [
        makeWorkoutSet({ weight: 100, reps: 5, doneAt: TEST_NOW }),
        makeWorkoutSet({ id: testUuid(301), position: 1, weight: 100, reps: 5 }),
      ],
    });
    const workout = () => [
      model.rows(TABLE_NAME.Workouts),
      model.rows(TABLE_NAME.WorkoutExercises),
      model.rows(TABLE_NAME.WorkoutSets),
    ];
    const before = workout();
    expect(model.execute(archive()).ok).toBe(true);
    expect(workout()).toEqual(before);
    const next = { id: testUuid(301), doneAt: testIsoAt(60) };
    expect(model.execute(makeCommand(COMMAND_KIND.CompleteWorkoutSet, next)).ok).toBe(true);
  });

  it('is said under the name the user sees', () => {
    const said = (seed: MemorySeed, locale: Locale = LOCALE.Ru) => {
      const settings = { [TABLE_NAME.UserSettings]: [makeSettings({ locale })] };
      const message = describeCommand(archive(), modelOf({ ...seed, ...settings }));
      return message?.ok === true && formatMessage('ru', message.message);
    };
    expect(said({})).toBe('В архиве: Присед');
    expect(said(EDITED)).toBe('В архиве: Приседания');
    expect(said({}, LOCALE.En)).toBe('В архиве: Squat');
  });

  it('refuses what the catalog has not, and what is in the archive', () => {
    expect(modelOf().execute(archive('flying'))).toEqual({
      ok: false,
      refusal: 'catalog_exercise_not_found',
    });
    expect(modelOf({ [ARCHIVED]: [makeArchivedExercise()] }).execute(archive())).toEqual({
      ok: false,
      refusal: 'exercise_archived',
    });
  });
});

describe('UnarchiveExercise', () => {
  it('takes the row of that exercise away and no other', () => {
    const other = makeArchivedExercise({ id: testUuid(96), exerciseSlug: 'deadlift' });
    const model = modelOf({ [ARCHIVED]: [makeArchivedExercise(), other] });
    expect(model.execute(unarchive()).ok).toBe(true);
    expect(model.rows(ARCHIVED)).toEqual([other]);
  });

  it('refuses what the catalog has not, and what is not in the archive', () => {
    expect(modelOf().execute(unarchive('flying'))).toEqual({
      ok: false,
      refusal: 'catalog_exercise_not_found',
    });
    expect(modelOf().execute(unarchive())).toEqual({
      ok: false,
      refusal: 'exercise_not_archived',
    });
  });
});

describe('the edits of an exercise in the archive', () => {
  const archived = { ...EDITED, [ARCHIVED]: [makeArchivedExercise()] };
  const edits = (exerciseSlug: string) => ({
    ...NO_CATALOG_EDITS,
    id: testUuid(82),
    exerciseSlug,
    note: 'Пояс',
    sets: [],
  });

  it('are neither saved nor reset', () => {
    const model = modelOf(archived);
    const refused = { ok: false, refusal: 'exercise_archived' };
    const save = makeCommand(COMMAND_KIND.SaveCatalogExercise, edits('squat'));
    expect(model.execute(save)).toEqual(refused);
    const reset = makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' });
    expect(model.execute(reset)).toEqual(refused);
  });

  it('of another one are saved, and the archive stays', () => {
    const model = modelOf(archived);
    const save = makeCommand(COMMAND_KIND.SaveCatalogExercise, edits('deadlift'));
    expect(model.execute(save).ok).toBe(true);
    expect(model.rows(ARCHIVED)).toEqual([makeArchivedExercise()]);
  });

  it('come back with the «Отменить» of a reset made before, and the exercise stays in it', () => {
    const model = modelOf(EDITED);
    const before = model.rows(SETS);
    const reset = model.execute(
      makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' }),
    );
    model.execute(archive());
    if (!reset.ok || reset.inverse === undefined) throw new Error('no «Отменить»');
    expect(model.execute({ ...archive(), ...reset.inverse }).ok).toBe(true);
    expect(model.rows(EDITS)).toMatchObject([{ name: 'Приседания' }]);
    expect(model.rows(SETS)).toMatchObject(before.map(({ id, reps }) => ({ id, reps })));
    expect(model.rows(ARCHIVED)).toHaveLength(1);
  });
});

// Requirements 4.9, the example: the exercise was archived by itself, then its group. The catalog has the
// squat in «Квадрицепс».
describe('an exercise that comes back while its group is in the archive', () => {
  const QUADS = makeArchivedGroup({ muscleGroup: 'quads', ownGroupId: null });
  const ALONE = makeArchivedExercise();
  const WITHOUT_GROUP = { muscleGroup: null, ownGroupId: null, changesGroup: true };

  it('is without a group, which is an edit; «Отменить» leaves no row of it', () => {
    const model = modelOf({ [ARCHIVED]: [ALONE], [GROUPS]: [QUADS] });
    const { before, result, undoResult, after } = roundTrip(model, unarchive());
    expect(result.ok && result.changes).toHaveLength(2);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
    model.execute(unarchive());
    expect(model.rows(ARCHIVED)).toEqual([]);
    expect(model.rows(EDITS)).toEqual([
      { id: EDITS_ID, exerciseSlug: 'squat', ...NO_CATALOG_EDITS, ...WITHOUT_GROUP },
    ]);
    // The group comes back without it.
    const group = { muscleGroup: 'quads', ownGroupId: null } as const;
    model.execute(makeCommand(COMMAND_KIND.UnarchiveGroup, group));
    expect(model.rows(EDITS)).toMatchObject([WITHOUT_GROUP]);
  });

  it('leaves the edits of another exercise alone, whatever id its row in the archive had', () => {
    const other = makeExerciseEdits({ id: ALONE.id, exerciseSlug: 'deadlift', note: 'Лямки' });
    const model = modelOf({ [ARCHIVED]: [ALONE], [GROUPS]: [QUADS], [EDITS]: [other] });
    const { before, after } = roundTrip(model, unarchive());
    expect(after).toEqual(before);
    model.execute(unarchive());
    expect(model.rows(EDITS)).toMatchObject([other, { id: EDITS_ID, exerciseSlug: 'squat' }]);
  });

  it.each<[string, Partial<CatalogEdits>, MemorySeed]>([
    ['the group of the catalog', { note: 'Пояс' }, { [GROUPS]: [QUADS] }],
    [
      'an own group the user gave it',
      { note: 'Пояс', ownGroupId: TEST_ID.OwnGroup, changesGroup: true },
      { [GROUPS]: [makeArchivedGroup()], [TABLE_NAME.OwnGroups]: [makeOwnGroup()] },
    ],
  ])('of %s keeps its other edits, and «Отменить» gives them as they were', (_name, own, seed) => {
    const edits = makeExerciseEdits(own);
    const model = modelOf({ ...EDITED, ...seed, [ARCHIVED]: [ALONE], [EDITS]: [edits] });
    const { before, undoResult, after } = roundTrip(model, unarchive());
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
    model.execute(unarchive());
    expect(model.rows(EDITS)).toMatchObject([{ note: 'Пояс', ...WITHOUT_GROUP }]);
    expect(model.rows(SETS)).toEqual(EDITED[SETS]);
  });

  it('stays where it is on an «Отменить» made before it was edited again', () => {
    const edited = makeExerciseEdits({ note: 'Пояс' });
    const starts: readonly MemorySeed[] = [{}, { [EDITS]: [edited] }];
    for (const start of starts) {
      // Without the row it is in the group of the archive again.
      const changes: (readonly [refusal: string, (id: string) => RowWrite])[] = [
        [
          'edits_changed',
          (id) => ({ table: EDITS, op: ROW_CHANGE_OP.Update, id, patch: { note: 'Лямки' } }),
        ],
        ['group_archived', (id) => ({ table: EDITS, op: ROW_CHANGE_OP.Delete, id })],
      ];
      for (const [refusal, change] of changes) {
        const model = modelOf({ [ARCHIVED]: [ALONE], [GROUPS]: [QUADS], ...start });
        const back = model.execute(unarchive());
        if (!back.ok || back.inverse === undefined) throw new Error('expected an inverse');
        model.commit([change(start[EDITS]?.[0]?.id ?? EDITS_ID)]);
        const before = model.domainState();
        expect(model.execute(back.inverse)).toEqual({ ok: false, refusal });
        expect(model.domainState()).toEqual(before);
      }
    }
  });

  it('nor takes the sets it was given since with it', () => {
    const model = modelOf({ [ARCHIVED]: [ALONE], [GROUPS]: [QUADS] });
    const back = model.execute(unarchive());
    if (!back.ok || back.inverse === undefined) throw new Error('expected an inverse');
    model.commit([upsertRow(SETS, makeExerciseEditSet({ editsId: EDITS_ID, reps: 5 }))]);
    expect(model.execute(back.inverse)).toEqual({ ok: false, refusal: 'edits_changed' });
    expect(model.rows(SETS)).toHaveLength(1);
  });

  it.each<[string, MemorySeed]>([
    ['its group in the archive', { [GROUPS]: [QUADS] }],
    ['its group there', {}],
  ])('an «Отменить» of a reset never takes the place of edits made since: %s', (_name, seed) => {
    const model = modelOf({ ...EDITED, ...seed });
    model.commit([upsertRow(EDITS, makeExerciseEdits({ note: 'Пояс', changesGroup: true }))]);
    const reset = model.execute(
      makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' }),
    );
    if (!reset.ok || reset.inverse === undefined) throw new Error('expected an inverse');
    const anew = makeExerciseEdits({ note: 'Лямки', changesGroup: true });
    model.commit([upsertRow(EDITS, anew)]);
    expect(model.execute(reset.inverse)).toEqual({ ok: false, refusal: 'edits_changed' });
    expect(model.rows(EDITS)).toEqual([anew]);
  });

  it('is said to be without a group; one whose group is not there, to be in its group', () => {
    const said = (seed: MemorySeed) => {
      const settings = { [TABLE_NAME.UserSettings]: [makeSettings({ locale: LOCALE.Ru })] };
      const model = modelOf({ [ARCHIVED]: [ALONE], ...settings, ...seed });
      const message = describeCommand(unarchive(), model);
      return message?.ok === true && formatMessage('ru', message.message);
    };
    expect(said({ [GROUPS]: [QUADS] })).toBe('Вернули: Присед → без группы');
    expect(said({})).toBe('Вернули: Присед → Квадрицепс');
  });

  it('by itself goes back to the same row in the archive', () => {
    const { before, undoResult, after } = roundTrip(
      modelOf({ ...EDITED, [ARCHIVED]: [ALONE] }),
      unarchive(),
    );
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
  });

  it('nothing changes an exercise that is in the archive with its group', () => {
    const model = modelOf({ ...EDITED, [GROUPS]: [QUADS] });
    const refused = { ok: false, refusal: 'group_archived' };
    const reset = makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' });
    const id = testUuid(82);
    const save = makeCommand(COMMAND_KIND.SaveCatalogExercise, {
      ...NO_CATALOG_EDITS,
      id,
      exerciseSlug: 'squat',
      sets: [],
    });
    for (const command of [archive(), reset, save]) {
      expect(model.execute(command)).toEqual(refused);
    }
    // Nor is another one put into it.
    const into = { exerciseSlug: 'deadlift', muscleGroup: 'quads', changesGroup: true } as const;
    const moved = { ...save, payload: { ...save.payload, ...into } };
    expect(model.execute(moved)).toEqual(refused);
  });

  // Requirements 4.7: the archived group is no edit; once it is back, it is one, and can be reset.
  it('a reset leaves it without a group until its group is back', () => {
    const model = modelOf({ ...EDITED, [GROUPS]: [QUADS] });
    const reset = makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' });
    const out = { note: 'Пояс', changesGroup: true } as const;
    model.commit([upsertRow(EDITS, makeExerciseEdits(out))]);
    expect(model.execute(reset).ok).toBe(true);
    expect(model.rows(EDITS)).toMatchObject([{ ...NO_CATALOG_EDITS, ...WITHOUT_GROUP }]);
    expect(model.execute(reset)).toEqual({ ok: false, refusal: 'nothing_edited' });
    const group = { muscleGroup: 'quads', ownGroupId: null } as const;
    model.execute(makeCommand(COMMAND_KIND.UnarchiveGroup, group));
    expect(model.execute(reset).ok).toBe(true);
    expect(model.rows(EDITS)).toEqual([]);
  });
});

// Requirements 4.7, 4.9: an own exercise goes there and comes back as one of the catalog does.
describe('an own exercise', () => {
  const OWN = namedExerciseOf(TEST_ID.Exercise, true);
  const CHEST = makeArchivedGroup({ muscleGroup: 'chest', ownGroupId: null });
  const PRESS = makeExercise({ muscleGroup: 'chest', note: 'Лавка на 3' });
  const NOWHERE = { muscleGroup: null, ownGroupId: null };
  const IN_ARCHIVE = makeArchivedExercise({ ...OWN });
  const own = (seed: MemorySeed = {}) =>
    modelOf({
      [TABLE_NAME.Exercises]: [PRESS],
      [TABLE_NAME.ExerciseSets]: [makeExerciseSet({ reps: 8 })],
      ...seed,
    });
  const refused = (refusal: string) => ({ ok: false, refusal });

  it.each([
    ['goes to the archive', archiveOf(OWN), {}, 1],
    ['comes back to its group', unarchiveOf(OWN), { [ARCHIVED]: [IN_ARCHIVE] }, 1],
    [
      'comes back without a group while that one is in the archive',
      unarchiveOf(OWN),
      { [ARCHIVED]: [IN_ARCHIVE], [GROUPS]: [CHEST] },
      2,
    ],
  ])('%s, and «Отменить» gives the rows as they were', (_name, command, seed, changes) => {
    const model = own(seed);
    const { before, result, undoResult, after } = roundTrip(model, command);
    expect(result.ok && result.changes).toHaveLength(changes);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
  });

  it('is named by its row, and nothing is written to the edits of the catalog', () => {
    const model = own({ [GROUPS]: [CHEST] });
    expect(model.execute(archiveOf(OWN))).toEqual(refused('group_archived'));
    model.commit([{ table: GROUPS, op: ROW_CHANGE_OP.Delete, id: CHEST.id }]);
    expect(model.execute(archiveOf(OWN)).ok).toBe(true);
    expect(model.rows(ARCHIVED)).toEqual([IN_ARCHIVE]);
    expect(model.execute(archiveOf(OWN))).toEqual(refused('exercise_archived'));
    // The catalog's squat is another exercise.
    expect(model.getArchivedExercise('squat')).toBeNull();
    model.commit([{ table: GROUPS, op: ROW_CHANGE_OP.Insert, id: CHEST.id, row: CHEST }]);
    expect(model.execute(unarchiveOf(OWN)).ok).toBe(true);
    expect(model.rows(TABLE_NAME.Exercises)).toEqual([{ ...PRESS, ...NOWHERE }]);
    expect([model.rows(EDITS), model.rows(ARCHIVED)]).toEqual([[], []]);
  });

  it('is said under its name, with the list it comes back to', () => {
    const said = (command: ReturnType<typeof archiveOf> | ReturnType<typeof unarchiveOf>) =>
      [{}, { [GROUPS]: [CHEST] }].map((seed) => {
        const message = describeCommand(command, own(seed));
        return message?.ok === true && formatMessage('ru', message.message);
      });
    expect(said(archiveOf(OWN))[0]).toBe('В архиве: Жим в Смите');
    expect(said(unarchiveOf(OWN))).toEqual([
      'Вернули: Жим в Смите → Грудь',
      'Вернули: Жим в Смите → без группы',
    ]);
  });

  it('is neither saved, deleted nor put into a workout while it is there', () => {
    const model = own({
      [ARCHIVED]: [IN_ARCHIVE],
      [TABLE_NAME.Workouts]: [makeWorkout()],
      [TABLE_NAME.UserSettings]: [makeSettings()],
    });
    const { sets } = makeExerciseForm();
    const commands = [
      makeCommand(COMMAND_KIND.SaveExercise, { ...PRESS, sets }),
      makeCommand(COMMAND_KIND.DeleteExercise, { id: PRESS.id }),
      makeCommand(COMMAND_KIND.AddWorkoutExercise, {
        id: TEST_ID.WorkoutExercise,
        workoutId: TEST_ID.Workout,
        ...OWN,
        sets: [{ id: testUuid(300), ...EMPTY_SET_VALUES }],
      }),
    ];
    for (const command of commands) {
      expect(model.execute(command)).toEqual(refused('exercise_archived'));
    }
  });

  it('stays out of the archive on an «Отменить» made before it was edited or deleted', () => {
    const seed = { [ARCHIVED]: [IN_ARCHIVE], [GROUPS]: [CHEST] };
    const changes: readonly (readonly [string, RowWrite])[] = [
      ['edits_changed', upsertRow(TABLE_NAME.Exercises, { ...PRESS, ...NOWHERE, note: 'x' })],
      ['edits_changed', upsertRow(TABLE_NAME.Exercises, { ...PRESS, muscleGroup: 'core' })],
      ['exercise_not_found', { table: 'exercises', op: ROW_CHANGE_OP.Delete, id: PRESS.id }],
    ];
    for (const [refusal, change] of changes) {
      const model = own(seed);
      const back = model.execute(unarchiveOf(OWN));
      if (!back.ok || back.inverse === undefined) throw new Error('expected an inverse');
      model.commit([change]);
      const before = model.domainState();
      expect(model.execute(back.inverse)).toEqual(refused(refusal));
      expect(model.domainState()).toEqual(before);
    }
  });

  it('a command names exactly one exercise', () => {
    const both = { ...OWN, exerciseSlug: 'squat' };
    const none = { exerciseSlug: null, exerciseId: null };
    for (const exercise of [both, none]) {
      expect(parseCommand(archiveOf(exercise)).ok).toBe(false);
      expect(parseCommand(unarchiveOf(exercise)).ok).toBe(false);
    }
  });
});

it.each([
  ['a catalog exercise', namedExerciseOf('squatt', false), 'catalog_exercise_not_found'],
  ['an own exercise', namedExerciseOf(testUuid(404), true), 'exercise_not_found'],
])(
  '%s that is not there: the toast is refused for the reason of the command',
  (_name, exercise, refusal) => {
    for (const command of [archiveOf(exercise), unarchiveOf(exercise)]) {
      expect(modelOf().execute(command)).toEqual({ ok: false, refusal });
      expect(describeCommand(command, modelOf())).toEqual({ ok: false, refusal });
    }
  },
);
