import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import { LOCALE, type Locale } from '../../model/constants';
import { type CatalogEdits, NO_CATALOG_EDITS } from '../../model/exercise-edits';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  DEADLIFT,
  fixedClock,
  makeArchivedExercise,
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
import { describeCommand } from '../describe/describe-command';
import { COMMAND_KIND } from '../vocabulary';
import { upsertRow } from './row-change-builders';

const clock = fixedClock();
const ARCHIVED = TABLE_NAME.ArchivedExercises;
const EDITS = TABLE_NAME.ExerciseEdits;
const SETS = TABLE_NAME.ExerciseEditSets;
const GROUPS = TABLE_NAME.ArchivedGroups;
const CATALOG = makeCatalog(1, SQUAT, DEADLIFT);

const archive = (exerciseSlug = 'squat') =>
  makeCommand(COMMAND_KIND.ArchiveCatalogExercise, { id: TEST_ID.ArchivedExercise, exerciseSlug });
const unarchive = (exerciseSlug = 'squat') =>
  makeCommand(COMMAND_KIND.UnarchiveCatalogExercise, { exerciseSlug });
const modelOf = (seed: MemorySeed = {}) => createMemoryModel(seed, TEST_ID.User, CATALOG);
const EDITED = {
  [EDITS]: [makeExerciseEdits({ name: 'Приседания' })],
  [SETS]: [makeExerciseEditSet({ reps: 5 })],
};

describe('ArchiveCatalogExercise', () => {
  it('writes the row that says so and none of the edits', () => {
    const model = modelOf();
    model.execute(archive(), clock);
    expect(model.rows(ARCHIVED)).toMatchObject([
      { id: TEST_ID.ArchivedExercise, userId: TEST_ID.User, exerciseSlug: 'squat' },
    ]);
    expect(model.rows(EDITS)).toEqual([]);
  });

  it.each([
    ['an edited exercise', EDITED],
    ['an exercise without edits', {}],
  ])('of %s is undone to the same rows; the edits are never touched', (_name, seed) => {
    const model = modelOf(seed);
    const edits = [model.rows(EDITS), model.rows(SETS)];
    const { before, result, undoResult, after } = roundTrip(model, archive(), clock);
    expect(result.ok && result.changes).toHaveLength(1);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
    expect([model.rows(EDITS), model.rows(SETS)]).toEqual(edits);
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
    expect(modelOf().execute(archive('flying'), clock)).toEqual({
      ok: false,
      refusal: 'catalog_exercise_not_found',
    });
    expect(modelOf({ [ARCHIVED]: [makeArchivedExercise()] }).execute(archive(), clock)).toEqual({
      ok: false,
      refusal: 'exercise_archived',
    });
  });
});

describe('UnarchiveCatalogExercise', () => {
  it('takes the row of that exercise away and no other', () => {
    const other = makeArchivedExercise({ id: testUuid(96), exerciseSlug: 'deadlift' });
    const model = modelOf({ [ARCHIVED]: [makeArchivedExercise(), other] });
    expect(model.execute(unarchive(), clock).ok).toBe(true);
    expect(model.rows(ARCHIVED)).toEqual([other]);
  });

  it('refuses what the catalog has not, and what is not in the archive', () => {
    expect(modelOf().execute(unarchive('flying'), clock)).toEqual({
      ok: false,
      refusal: 'catalog_exercise_not_found',
    });
    expect(modelOf().execute(unarchive(), clock)).toEqual({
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
    expect(model.execute(save, clock)).toEqual(refused);
    const reset = makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' });
    expect(model.execute(reset, clock)).toEqual(refused);
  });

  it('of another one are saved, and the archive stays', () => {
    const model = modelOf(archived);
    const save = makeCommand(COMMAND_KIND.SaveCatalogExercise, edits('deadlift'));
    expect(model.execute(save, clock).ok).toBe(true);
    expect(model.rows(ARCHIVED)).toEqual([makeArchivedExercise()]);
  });

  it('come back with the «Отменить» of a reset made before, and the exercise stays in it', () => {
    const model = modelOf(EDITED);
    const before = model.rows(SETS);
    const reset = model.execute(
      makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' }),
      clock,
    );
    model.execute(archive(), clock);
    if (!reset.ok || reset.inverse === undefined) throw new Error('no «Отменить»');
    expect(model.execute({ ...archive(), ...reset.inverse }, clock).ok).toBe(true);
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

  it('is without a group, which is an edit; its first row stays, empty, after «Отменить»', () => {
    const model = modelOf({ [ARCHIVED]: [ALONE], [GROUPS]: [QUADS] });
    const { result, undoResult, after } = roundTrip(model, unarchive(), clock);
    expect(result.ok && result.changes).toHaveLength(2);
    expect(undoResult?.ok).toBe(true);
    expect(after[ARCHIVED]).toMatchObject([{ id: ALONE.id, exerciseSlug: 'squat' }]);
    expect(after[EDITS]).toMatchObject([{ exerciseSlug: 'squat', ...NO_CATALOG_EDITS }]);
    model.execute(unarchive(), clock);
    expect(model.rows(ARCHIVED)).toEqual([]);
    expect(model.rows(EDITS)).toMatchObject([{ ...NO_CATALOG_EDITS, ...WITHOUT_GROUP }]);
    // The group comes back without it.
    const group = { muscleGroup: 'quads', ownGroupId: null } as const;
    model.execute(makeCommand(COMMAND_KIND.UnarchiveGroup, group), clock);
    expect(model.rows(EDITS)).toMatchObject([WITHOUT_GROUP]);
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
    const { before, undoResult, after } = roundTrip(model, unarchive(), clock);
    expect(undoResult?.ok).toBe(true);
    expect(after).toEqual(before);
    model.execute(unarchive(), clock);
    expect(model.rows(EDITS)).toMatchObject([{ note: 'Пояс', ...WITHOUT_GROUP }]);
    expect(model.rows(SETS)).toEqual(EDITED[SETS]);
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
      clock,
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
      expect(model.execute(command, clock)).toEqual(refused);
    }
    // Nor is another one put into it.
    const into = { exerciseSlug: 'deadlift', muscleGroup: 'quads', changesGroup: true } as const;
    const moved = { ...save, payload: { ...save.payload, ...into } };
    expect(model.execute(moved, clock)).toEqual(refused);
  });

  // Requirements 4.7: the archived group is no edit; once it is back, it is one, and can be reset.
  it('a reset leaves it without a group until its group is back', () => {
    const model = modelOf({ ...EDITED, [GROUPS]: [QUADS] });
    const reset = makeCommand(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: 'squat' });
    const out = { note: 'Пояс', changesGroup: true } as const;
    model.commit([upsertRow(EDITS, makeExerciseEdits(out), unarchive())]);
    expect(model.execute(reset, clock).ok).toBe(true);
    expect(model.rows(EDITS)).toMatchObject([{ ...NO_CATALOG_EDITS, ...WITHOUT_GROUP }]);
    expect(model.execute(reset, clock)).toEqual({ ok: false, refusal: 'nothing_edited' });
    const group = { muscleGroup: 'quads', ownGroupId: null } as const;
    model.execute(makeCommand(COMMAND_KIND.UnarchiveGroup, group), clock);
    expect(model.execute(reset, clock).ok).toBe(true);
    expect(model.rows(EDITS)).toMatchObject([NO_CATALOG_EDITS]);
  });
});
