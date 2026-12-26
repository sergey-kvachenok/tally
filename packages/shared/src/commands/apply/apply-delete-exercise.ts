import { TABLE_NAME } from '../../model/row-change-tables';
import { isCardOfOwn } from '../../workout/entry';
import { restoreExercisePayloadOf } from '../payloads/delete-exercise';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { cardsRemoved, cardsRestored } from './card-changes';
import { openOwnExerciseOf } from './library-exercise-of';
import { applied, deleteRow, insertRow, refuse } from './row-change-builders';
import { setChanges } from './set-changes';

/**
 * «Удалить упражнение» (requirements 4.7): the user's own exercise with every set of it, and with its
 * cards in the running workout. One that has a finished workout is archived instead.
 */
export const applyDeleteExercise: Applier<typeof COMMAND_KIND.DeleteExercise> = (
  model,
  command,
) => {
  const { id } = command.payload;
  const found = openOwnExerciseOf(model, id);
  if (!found.ok) return found;
  if (model.countFinishedWorkouts(id) > 0) return refuse(REFUSAL_REASON.ExerciseHasHistory);
  const sets = model.getExerciseSets(id);
  const running = model.getRunningWorkout();
  const { changes, removed } =
    running === null
      ? { changes: [], removed: [] }
      : cardsRemoved(model, running.id, isCardOfOwn(id));
  return applied(
    [
      ...changes,
      ...sets.map((set) => deleteRow(TABLE_NAME.ExerciseSets, set.id)),
      deleteRow(TABLE_NAME.Exercises, id),
    ],
    {
      kind: COMMAND_KIND.RestoreExercise,
      payload: restoreExercisePayloadOf(found.own, sets, removed),
    },
  );
};

/** The «Отменить» of a delete: the rows as they were, whether a form could save them or not. */
export const applyRestoreExercise: Applier<typeof COMMAND_KIND.RestoreExercise> = (
  model,
  command,
) => {
  const { sets, cards, ...exercise } = command.payload;
  if (model.getExercise(exercise.id) !== null) return refuse(REFUSAL_REASON.ExerciseExists);
  const running = model.getRunningWorkout();
  if (cards.some(({ workoutId }) => workoutId !== running?.id)) {
    return refuse(REFUSAL_REASON.WorkoutNotFound);
  }
  return applied([
    insertRow(TABLE_NAME.Exercises, exercise),
    ...setChanges(TABLE_NAME.ExerciseSets, { exerciseId: exercise.id }, { sets, stored: [] }),
    ...(running === null ? [] : cardsRestored(model, running.id, cards)),
  ]);
};
