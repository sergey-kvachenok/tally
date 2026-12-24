import { catalogFields, exerciseAsEdited } from '../../exercise/catalog-edits';
import { type Group, isGroupArchived, listOf } from '../../exercise/groups';
import { FALLBACK_LOCALE } from '../../model/constants';
import type { ExerciseFields } from '../../model/exercise';
import type { ExerciseEdits } from '../../model/exercise-edits';
import type { CatalogEntry } from '../../model/table-shape/catalog-tables';
import { REFUSAL_REASON } from '../refusal';
import type { ApplyRefusal } from './apply-result';
import { knownGroups } from './known-groups';
import type { ReadModel } from './read-model';
import { refuse } from './row-change-builders';

/** A catalog exercise as the account has it. */
export type KnownCatalogExercise = {
  readonly entry: CatalogEntry;
  /** What the catalog says of it, in one language: a command compares no name. */
  readonly catalog: ExerciseFields;
  readonly edits: ExerciseEdits | null;
  readonly groups: readonly Group[];
  /** Where it is listed under its edits. */
  readonly list: Group;
  /** Its group in the catalog, whatever the edits say, is in the archive. */
  readonly isCatalogGroupArchived: boolean;
};
type Found = ({ readonly ok: true } & KnownCatalogExercise) | ApplyRefusal;

/** A catalog exercise, in the archive or not; refused when the catalog has none. */
export const catalogExerciseOf = (model: ReadModel, exerciseSlug: string): Found => {
  const entry = model.getCatalogEntry(exerciseSlug);
  if (entry === null) return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  const catalog = catalogFields(entry, FALLBACK_LOCALE);
  const edits = model.getExerciseEdits(exerciseSlug);
  const groups = knownGroups(model);
  const list = listOf(groups, exerciseAsEdited(catalog, edits ?? undefined));
  const isCatalogGroupArchived = isGroupArchived(groups, catalog);
  return { ok: true, entry, catalog, edits, groups, list, isCatalogGroupArchived };
};

/** The catalog exercise a command changes; refused also when it is in the archive, alone or with its group. */
export const openCatalogExerciseOf = (model: ReadModel, exerciseSlug: string): Found => {
  const found = catalogExerciseOf(model, exerciseSlug);
  if (!found.ok) return found;
  if (model.getArchivedExercise(exerciseSlug) !== null) {
    return refuse(REFUSAL_REASON.ExerciseArchived);
  }
  return found.list.isArchived ? refuse(REFUSAL_REASON.GroupArchived) : found;
};
