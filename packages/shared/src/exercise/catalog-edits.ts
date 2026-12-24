import { cardioFieldsOf, cardioFlagsOf } from '../model/cardio-fields';
import type { Locale } from '../model/constants';
import {
  EMPTY_EXERCISE_SETTINGS,
  type ExerciseFields,
  type ExerciseSettings,
  type PlannedSet,
} from '../model/exercise';
import { type CatalogEdits, NO_CATALOG_EDITS } from '../model/exercise-edits';
import { NO_GROUP } from '../model/group';
import type { CatalogEntry } from '../model/table-shape/catalog-tables';
import { areNewSets } from './exercise-form';
import { EXERCISE_PART, type ExercisePart, picked, withEquipmentOfType } from './exercise-parts';
import { DEFAULT_SET_TIMER_MODE, NO_WEIGHT_STEP } from './exercise-settings';
import { recordedExercise } from './recorded-form';

// A catalog exercise as the user has it: what the catalog says, under the user's edits of it
// (requirements 2.3; the stored shape: model/exercise-edits.ts). The two are joined and told apart
// only here.

/** What the catalog says of an exercise, its name in one language, as an exercise with nothing of the user's. */
export const catalogFields = (
  { names, type, muscleGroup, equipment, ...flags }: CatalogEntry,
  locale: Locale,
): ExerciseFields => ({
  ...EMPTY_EXERCISE_SETTINGS,
  name: names[locale],
  type,
  ...NO_GROUP,
  muscleGroup,
  equipment,
  ...cardioFlagsOf(cardioFieldsOf(flags)),
});

type EditedPart = {
  /** The flag that says the part is edited. */
  readonly flag: 'changesGroup' | 'changesEquipment' | 'changesCardioFields';
  readonly part: ExercisePart;
};

/** What the catalog says besides the name and the type, and the user can take away. */
const EDITED_PARTS: readonly EditedPart[] = [
  { flag: 'changesGroup', part: EXERCISE_PART.Group },
  { flag: 'changesEquipment', part: EXERCISE_PART.Equipment },
  { flag: 'changesCardioFields', part: EXERCISE_PART.CardioFields },
];

/** The settings among the fields of an exercise, or of a stored row. */
const settingsOf = (from: ExerciseSettings): ExerciseSettings => ({
  ...EMPTY_EXERCISE_SETTINGS,
  ...picked(from, Object.keys(EMPTY_EXERCISE_SETTINGS) as (keyof ExerciseSettings)[]),
});

/** The edits over what the catalog says, with what the type does not have too. */
const joined = (catalog: ExerciseFields, edits: CatalogEdits): ExerciseFields =>
  EDITED_PARTS.reduce<ExerciseFields>(
    (made, { flag, part }) => (edits[flag] ? made : { ...made, ...picked(catalog, part.fields) }),
    {
      ...settingsOf(edits),
      name: edits.name ?? catalog.name,
      type: edits.type ?? catalog.type,
      muscleGroup: edits.muscleGroup,
      ownGroupId: edits.ownGroupId,
    },
  );

/** The exercise as the user has it; without edits, as the catalog says. */
export const exerciseAsEdited = (
  catalog: ExerciseFields,
  edits: CatalogEdits = NO_CATALOG_EDITS,
): ExerciseFields => recordedExercise(joined(catalog, edits));

/**
 * The same for the form: under a type that has no muscle group, or does not choose what it records, it
 * keeps the catalog's, so that the catalog's type chosen again finds them. The equipment goes with a
 * type that has none, as when the type is chosen in the form (switchType).
 */
export const openedAsEdited = (
  catalog: ExerciseFields,
  edits: CatalogEdits = NO_CATALOG_EDITS,
): ExerciseFields => withEquipmentOfType(joined(catalog, edits));

const isSameEdits = (a: CatalogEdits, b: CatalogEdits): boolean =>
  (Object.keys(NO_CATALOG_EDITS) as (keyof CatalogEdits)[]).every((field) => a[field] === b[field]);

const isSame = (
  a: ExerciseFields,
  b: ExerciseFields,
  fields: readonly (keyof ExerciseFields)[],
): boolean => fields.every((field) => a[field] === b[field]);

type Versions = {
  readonly catalog: ExerciseFields;
  /** The edits before, and the exercise as they made it. */
  readonly before: CatalogEdits;
  readonly opened: ExerciseFields;
  readonly form: ExerciseFields;
};

/** The name or the type. */
const editedField = <F extends 'name' | 'type'>(
  { catalog, before, opened, form }: Versions,
  field: F,
): CatalogEdits[F] => {
  if (form[field] === opened[field]) return before[field];
  return form[field] === catalog[field] ? null : (form[field] as CatalogEdits[F]);
};

const editedPart = (
  { catalog, before, opened, form }: Versions,
  { flag, part: { isOf, fields } }: EditedPart,
): Partial<CatalogEdits> => {
  const isUntouched = isOf(opened) && isSame(form, opened, fields);
  if (isOf(form) && isUntouched) return picked<CatalogEdits>(before, [flag, ...fields]);
  if (!isOf(form) || isSame(form, catalog, fields)) {
    return picked<CatalogEdits>(NO_CATALOG_EDITS, [flag, ...fields]);
  }
  return { ...picked(form, fields), [flag]: true };
};

/** The settings, with nothing chosen where what is chosen applies without a choice too. */
const chosenSettings = (form: ExerciseSettings): ExerciseSettings => ({
  ...settingsOf(form),
  ...(form.weightStep === null && form.ownWeightStep === null ? NO_WEIGHT_STEP : {}),
  timerMode: form.timerMode === DEFAULT_SET_TIMER_MODE ? null : form.timerMode,
});

/**
 * What counts as an edit (requirements 4.7 «Сбросить свои правки»): a field that differs from what the
 * catalog says. One that is still as the form was opened with it stays what it was, edited or not: the
 * catalog may have changed under an edit, and a name may be the catalog's of another language. A field
 * the catalog says nothing of is edited once it holds something, and the sets once they are not the one
 * empty set there is without them. "Without a group" is written as such whatever the catalog says:
 * hasCatalogEdits knows when it is no edit.
 */
export const catalogEditsOf = <S extends PlannedSet>(
  catalog: ExerciseFields,
  before: CatalogEdits | undefined,
  { sets, ...form }: ExerciseFields & { readonly sets: readonly S[] },
): CatalogEdits & { readonly sets: readonly S[] } => {
  const versions = {
    catalog,
    before: before ?? NO_CATALOG_EDITS,
    opened: exerciseAsEdited(catalog, before),
    form,
  };
  return EDITED_PARTS.reduce((edits, part) => ({ ...edits, ...editedPart(versions, part) }), {
    ...NO_CATALOG_EDITS,
    ...chosenSettings(form),
    name: editedField(versions, 'name'),
    type: editedField(versions, 'type'),
    sets: areNewSets(sets) ? [] : sets,
  });
};

/** The edits with the exercise taken out of its group. */
export const withoutGroup = (edits: CatalogEdits): CatalogEdits => ({
  ...edits,
  ...NO_GROUP,
  changesGroup: true,
});

/**
 * The edits after a reset: none, but for an exercise whose group in the catalog is in the archive, which
 * is left without a group (requirements 4.7).
 */
export const resetEdits = (isCatalogGroupArchived: boolean): CatalogEdits =>
  isCatalogGroupArchived ? withoutGroup(NO_CATALOG_EDITS) : NO_CATALOG_EDITS;

/** Whether the edits or the sets the user gave a catalog exercise say anything over the catalog. */
export const saysAnything = (edits: CatalogEdits, sets: { readonly length: number }): boolean =>
  sets.length > 0 || !isSameEdits(edits, NO_CATALOG_EDITS);

/**
 * Whether anything of a catalog exercise is edited, so that there is something to reset (requirements
 * 4.7). While its group in the catalog is in the archive, "without a group" is no edit; once the group is
 * back, it is one again.
 */
export const hasCatalogEdits = (
  edits: CatalogEdits,
  sets: { readonly length: number },
  isCatalogGroupArchived: boolean,
): boolean =>
  saysAnything(edits, sets) &&
  !(sets.length === 0 && isSameEdits(edits, resetEdits(isCatalogGroupArchived)));
