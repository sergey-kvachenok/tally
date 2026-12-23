import type { CatalogEntry } from '../../model/table-shape/catalog-tables';
import { REFUSAL_REASON } from '../refusal';
import type { ApplyRefusal } from './apply-result';
import type { ReadModel } from './read-model';
import { refuse } from './row-change-builders';

type Found = { readonly ok: true; readonly entry: CatalogEntry } | ApplyRefusal;

/** The catalog exercise a command changes; refused when the catalog has none or it is in the archive. */
export const catalogExerciseOf = (model: ReadModel, exerciseSlug: string): Found => {
  const entry = model.getCatalogEntry(exerciseSlug);
  if (entry === null) return refuse(REFUSAL_REASON.CatalogExerciseNotFound);
  return model.getArchivedExercise(exerciseSlug) === null
    ? { ok: true, entry }
    : refuse(REFUSAL_REASON.ExerciseArchived);
};
