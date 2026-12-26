import { catalogFields, exerciseAsEdited } from '../../exercise/catalog-edits';
import { type Group, isGroupArchived, listOf } from '../../exercise/groups';
import { FALLBACK_LOCALE, type Locale } from '../../model/constants';
import type { Exercise, ExerciseFields } from '../../model/exercise';
import type { ExerciseEdits } from '../../model/exercise-edits';
import { exerciseKeyOf, type NamedExercise } from '../../model/named-exercise';
import type { CatalogEntry } from '../../model/table-shape/catalog-tables';
import { REFUSAL_REASON } from '../refusal';
import type { Found } from './apply-result';
import { knownGroups } from './known-groups';
import type { ReadModel } from './read-model';
import { refuse } from './row-change-builders';

/** An exercise as the library has it. */
export type KnownExercise = {
  readonly exercise: ExerciseFields;
  /** The row of an own one. */
  readonly own: Exercise | null;
  /** The row of the user's edits of one of the catalog. */
  readonly edits: ExerciseEdits | null;
  readonly groups: readonly Group[];
  /** Where it is listed. */
  readonly list: Group;
};
/** A catalog exercise as the user has it. */
export type KnownCatalogExercise = KnownExercise & {
  readonly entry: CatalogEntry;
  /** What the catalog says of it. */
  readonly catalog: ExerciseFields;
  /** Its group in the catalog, whatever the edits say, is in the archive. */
  readonly isCatalogGroupArchived: boolean;
};
type KnownOwnExercise = KnownExercise & { readonly own: Exercise };

/**
 * A catalog exercise, in the archive or not; refused when the catalog has none. Its name is in `locale`,
 * which only a text for the user gives: a command compares no name.
 */
const catalogExerciseOf = (
  model: ReadModel,
  exerciseSlug: string,
  locale: Locale = FALLBACK_LOCALE,
): Found<KnownCatalogExercise> => {
  const entry = model.getCatalogEntry(exerciseSlug);
  if (entry === null) return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  const catalog = catalogFields(entry, locale);
  const edits = model.getExerciseEdits(exerciseSlug);
  const exercise = exerciseAsEdited(catalog, edits ?? undefined);
  const groups = knownGroups(model);
  const list = listOf(groups, exercise);
  const isCatalogGroupArchived = isGroupArchived(groups, catalog);
  const known = { exercise, own: null, edits, groups, list };
  return { ok: true, ...known, entry, catalog, isCatalogGroupArchived };
};

/** An own exercise, in the archive or not; refused when there is none. */
const ownExerciseOf = (model: ReadModel, id: string): Found<KnownOwnExercise> => {
  const own = model.getExercise(id);
  if (own === null) return refuse(REFUSAL_REASON.ExerciseNotFound);
  const groups = knownGroups(model);
  return { ok: true, exercise: own, own, edits: null, groups, list: listOf(groups, own) };
};

/** An exercise of either kind, in the archive or not. */
export const libraryExerciseOf = (
  model: ReadModel,
  { exerciseSlug, exerciseId }: NamedExercise,
  locale?: Locale,
): Found<KnownExercise> => {
  if (exerciseSlug !== null) return catalogExerciseOf(model, exerciseSlug, locale);
  return exerciseId === null
    ? refuse(REFUSAL_REASON.ExerciseNotFound)
    : ownExerciseOf(model, exerciseId);
};

/** The exercise a command changes or uses; refused when it is in the archive, alone or with its group. */
const outsideArchive = <T extends KnownExercise>(
  model: ReadModel,
  key: string,
  found: Found<T>,
): Found<T> => {
  if (!found.ok) return found;
  if (model.getArchivedExercise(key) !== null) return refuse(REFUSAL_REASON.ExerciseArchived);
  return found.list.isArchived ? refuse(REFUSAL_REASON.GroupArchived) : found;
};

export const openCatalogExerciseOf = (
  model: ReadModel,
  exerciseSlug: string,
): Found<KnownCatalogExercise> =>
  outsideArchive(model, exerciseSlug, catalogExerciseOf(model, exerciseSlug));

export const openOwnExerciseOf = (model: ReadModel, id: string): Found<KnownOwnExercise> =>
  outsideArchive(model, id, ownExerciseOf(model, id));

export const openExerciseOf = (model: ReadModel, named: NamedExercise): Found<KnownExercise> =>
  outsideArchive(model, exerciseKeyOf(named) ?? '', libraryExerciseOf(model, named));
