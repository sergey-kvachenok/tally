import { CARDIO_FLAG, cardioFieldsOf, cardioFlagsOf } from '../model/cardio-fields';
import type { Locale } from '../model/constants';
import {
  EMPTY_EXERCISE_SETTINGS,
  type ExerciseFields,
  type ExerciseSettings,
  type PlannedSet,
} from '../model/exercise';
import { type CatalogEdits, NO_CATALOG_EDITS } from '../model/exercise-edits';
import type { ExerciseType } from '../model/exercise-constants';
import type { CatalogEntry } from '../model/table-shape/catalog-tables';
import { areNewSets } from './exercise-form';
import { DEFAULT_SET_TIMER_MODE, NO_EQUIPMENT, NO_WEIGHT_STEP } from './exercise-settings';
import { hasEquipment, hasMuscleGroup, isCardio } from './exercise-type';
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
  muscleGroup,
  equipment,
  ...cardioFlagsOf(cardioFieldsOf(flags)),
});

type Part = {
  /** The flag that says the part is edited. */
  readonly flag: 'changesMuscleGroup' | 'changesEquipment' | 'changesCardioFields';
  readonly fields: readonly (keyof ExerciseFields)[];
  /** The types that have it. */
  readonly isOf: (exercise: { readonly type: ExerciseType }) => boolean;
};

/** What the catalog says besides the name and the type, and the user can take away. */
const PARTS: readonly Part[] = [
  { flag: 'changesMuscleGroup', fields: ['muscleGroup'], isOf: hasMuscleGroup },
  { flag: 'changesEquipment', fields: ['equipment', 'usesOwnEquipment'], isOf: hasEquipment },
  { flag: 'changesCardioFields', fields: Object.values(CARDIO_FLAG), isOf: isCardio },
];

const picked = <T extends object>(from: T, fields: readonly (keyof T)[]): Partial<T> =>
  Object.fromEntries(fields.map((field) => [field, from[field]])) as Partial<T>;

/** The settings among the fields of an exercise, or of a stored row. */
const settingsOf = (from: ExerciseSettings): ExerciseSettings => ({
  ...EMPTY_EXERCISE_SETTINGS,
  ...picked(from, Object.keys(EMPTY_EXERCISE_SETTINGS) as (keyof ExerciseSettings)[]),
});

/** The edits over what the catalog says, with what the type does not have too. */
const joined = (catalog: ExerciseFields, edits: CatalogEdits): ExerciseFields =>
  PARTS.reduce<ExerciseFields>(
    (made, { flag, fields }) => (edits[flag] ? made : { ...made, ...picked(catalog, fields) }),
    {
      ...settingsOf(edits),
      name: edits.name ?? catalog.name,
      type: edits.type ?? catalog.type,
      muscleGroup: edits.muscleGroup,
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
): ExerciseFields => {
  const exercise = joined(catalog, edits);
  return hasEquipment(exercise) ? exercise : { ...exercise, ...NO_EQUIPMENT };
};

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
  { flag, fields, isOf }: Part,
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
 * empty set there is without them.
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
  return PARTS.reduce((edits, part) => ({ ...edits, ...editedPart(versions, part) }), {
    ...NO_CATALOG_EDITS,
    ...chosenSettings(form),
    name: editedField(versions, 'name'),
    type: editedField(versions, 'type'),
    sets: areNewSets(sets) ? [] : sets,
  });
};

/** Whether anything of a catalog exercise is edited; `sets` are the ones the user gave it. */
export const hasCatalogEdits = (edits: CatalogEdits, sets: { readonly length: number }): boolean =>
  sets.length > 0 ||
  (Object.keys(NO_CATALOG_EDITS) as (keyof CatalogEdits)[]).some(
    (field) => edits[field] !== NO_CATALOG_EDITS[field],
  );
