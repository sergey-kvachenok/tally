import type { UserExercise } from '../../model/user-exercise';
import type { Workout, WorkoutExercise } from '../../model/workout';
import type { CardSet } from '../payloads/card-sets';
import { REFUSAL_REASON } from '../refusal';
import type { ApplyRefusal } from './apply-result';
import { findCard, findWorkout, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import { refuse } from './row-change-builders';

// Lookups of the card commands (feed: add, remove, replace, skip, reorder), refusing like
// lookups.ts instead of returning null.

export type CardInWorkout = { readonly card: WorkoutExercise; readonly workout: Workout };

/** A card whose workout exists and is not in the trash. */
export const findCardInWorkout = (
  model: ReadModel,
  cardId: string,
): CardInWorkout | ApplyRefusal => {
  const card = findCard(model, cardId);
  if (isRefusal(card)) return card;
  const workout = findWorkout(model, card.workoutId);
  return isRefusal(workout) ? workout : { card, workout };
};

/** A library row of this user. */
export const findExercise = (model: ReadModel, id: string): UserExercise | ApplyRefusal =>
  model.getExercise(id) ?? refuse(REFUSAL_REASON.ExerciseNotFound);

/**
 * The exercise a card points at: the row itself, or the row it was merged into (a second
 * device's library row of a catalog exercise the account already had, decisions/commands.md),
 * so a card added on that device keeps its sets.
 */
export const liveExerciseId = (model: ReadModel, id: string): string | ApplyRefusal => {
  const exercise = findExercise(model, id);
  if (isRefusal(exercise) || exercise.mergedInto === null) {
    return isRefusal(exercise) ? exercise : exercise.id;
  }
  // The merge target must be this user's live row; a link anywhere else is not followed.
  const target = model.getExercise(exercise.mergedInto);
  return target?.mergedInto === null ? target.id : refuse(REFUSAL_REASON.ExerciseNotFound);
};

/** The sets a card command creates need free ids. */
export const checkNewCardSets = (
  model: ReadModel,
  sets: readonly CardSet[],
): ApplyRefusal | null =>
  sets.some((set) => model.getSet(set.id) !== null) ? refuse(REFUSAL_REASON.SetExists) : null;
