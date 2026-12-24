import { isGroupArchived } from '../../exercise/groups';
import type { ExerciseSet } from '../../model/exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { groupRefusal, knownGroups } from './known-groups';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { applied, refuse, upsertRow } from './row-change-builders';
import { placed, setChanges } from './set-changes';

type FormCommand = CommandOf<typeof COMMAND_KIND.CreateExercise | typeof COMMAND_KIND.SaveExercise>;

/**
 * The exercise and every set of the form as whole rows, changed or not: a command says all of what it
 * leaves, so it does not depend on an earlier one the server refused (decisions/offline.md, "The user
 * decides about a refusal"). Of the `stored` sets, one the form has no more goes.
 */
const formChanges = (
  { userId }: ReadModel,
  command: FormCommand,
  stored: readonly ExerciseSet[],
): readonly RowChange[] => {
  const { sets, ...fields } = command.payload;
  const parent = { userId, exerciseId: fields.id };
  return [
    upsertRow(TABLE_NAME.Exercises, { ...fields, userId }, command),
    ...setChanges(TABLE_NAME.ExerciseSets, parent, { sets: placed(sets), stored }, command),
  ];
};

/** A new own exercise with its sets (requirements 4.6). It destroys nothing, so it has no inverse. */
export const applyCreateExercise: Applier<typeof COMMAND_KIND.CreateExercise> = (model, command) =>
  model.getExercise(command.payload.id) === null
    ? (groupRefusal(knownGroups(model), command.payload) ??
      applied(formChanges(model, command, [])))
    : refuse(REFUSAL_REASON.ExerciseExists);

/**
 * The form of an own exercise saved (requirements 4.7): the exercise and its sets become the form's.
 * The requirements give it no «Отменить», so it has no inverse.
 */
export const applySaveExercise: Applier<typeof COMMAND_KIND.SaveExercise> = (model, command) => {
  const exercise = model.getExercise(command.payload.id);
  if (exercise === null) return refuse(REFUSAL_REASON.ExerciseNotFound);
  const groups = knownGroups(model);
  if (isGroupArchived(groups, exercise)) return refuse(REFUSAL_REASON.GroupArchived);
  return (
    groupRefusal(groups, command.payload) ??
    applied(formChanges(model, command, model.getExerciseSets(exercise.id)))
  );
};
