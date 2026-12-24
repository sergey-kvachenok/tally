import { isGroupArchived } from '../../exercise/groups';
import { TABLE_NAME } from '../../model/row-change-tables';
import { restoreExercisePayloadOf } from '../payloads/delete-exercise';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { cardsRemoved, cardsRestored } from './card-changes';
import { knownGroups } from './known-groups';
import { applied, deleteRow, refuse, upsertRow } from './row-change-builders';
import { setChanges } from './set-changes';

/**
 * «Удалить упражнение» (requirements 4.7): the user's own exercise with every set of it, and with its
 * cards in the running workout.
 */
export const applyDeleteExercise: Applier<typeof COMMAND_KIND.DeleteExercise> = (
  model,
  command,
) => {
  const { id } = command.payload;
  const exercise = model.getExercise(id);
  if (exercise === null) return refuse(REFUSAL_REASON.ExerciseNotFound);
  if (isGroupArchived(knownGroups(model), exercise)) return refuse(REFUSAL_REASON.GroupArchived);
  const sets = model.getExerciseSets(id);
  const running = model.getRunningWorkout(model.userId);
  const { changes, removed } =
    running === null
      ? { changes: [], removed: [] }
      : cardsRemoved(model, running.id, ({ exerciseId }) => exerciseId === id, command);
  return applied(
    [
      ...changes,
      ...sets.map((set) => deleteRow(TABLE_NAME.ExerciseSets, set.id, command)),
      deleteRow(TABLE_NAME.Exercises, id, command),
    ],
    {
      kind: COMMAND_KIND.RestoreExercise,
      payload: restoreExercisePayloadOf(exercise, sets, removed),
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
  const { userId } = model;
  const running = model.getRunningWorkout(userId);
  if (cards.some(({ workoutId }) => workoutId !== running?.id)) {
    return refuse(REFUSAL_REASON.WorkoutNotFound);
  }
  return applied([
    upsertRow(TABLE_NAME.Exercises, { ...exercise, userId }, command),
    ...setChanges(
      TABLE_NAME.ExerciseSets,
      { userId, exerciseId: exercise.id },
      { sets, stored: [] },
      command,
    ),
    ...(running === null ? [] : cardsRestored(model, running.id, cards, command)),
  ]);
};
