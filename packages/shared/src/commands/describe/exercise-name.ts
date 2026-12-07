import { catalogName, type LocalizedName, ownName } from '../../i18n/localized-name';
import type { ReadModel } from '../apply/read-model';

/**
 * The name of a library exercise as the screen shows it: its own name, else its catalog names
 * per locale. A merged row is named by the row it was merged into. null = no usable name.
 */
export const exerciseNameOf = (model: ReadModel, exerciseId: string): LocalizedName | null => {
  const row = model.getExercise(exerciseId);
  if (row === null) return null;
  const live = (row.mergedInto === null ? null : model.getExercise(row.mergedInto)) ?? row;
  if (live.name !== null) return ownName(live.name);
  if (live.catalogId === null) return null;
  const name = catalogName(model.getCatalogNames(live.catalogId));
  return name.fallback === '' ? null : name;
};

/** The card an automatic reorder lifts: the one whose position goes down in the new order. */
export const liftedCardOf = (
  model: ReadModel,
  workoutId: string,
  order: readonly string[],
): string | null => {
  const before = model.getExercisesOfWorkout(workoutId).map((card) => card.id);
  return order.find((id, index) => index < before.indexOf(id)) ?? null;
};
