import { isGroupArchived } from '../../exercise/groups';
import type { ExerciseSet } from '../../model/exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { knownGroups, putRefusal } from './known-groups';
import type { RowChange } from './row-change';
import { applied, insertRow, refuse, upsertRow } from './row-change-builders';
import { placed, setChanges } from './set-changes';

type FormCommand = CommandOf<typeof COMMAND_KIND.CreateExercise | typeof COMMAND_KIND.SaveExercise>;

/**
 * The exercise and every set of the form as whole rows, changed or not (decisions/commands.md, "The form
 * of an own exercise is one command"). Of the `stored` sets, one the form has no more goes.
 */
const formChanges = (
  { kind, payload }: FormCommand,
  stored: readonly ExerciseSet[],
): readonly RowChange[] => {
  const { sets, ...fields } = payload;
  const written = kind === COMMAND_KIND.CreateExercise ? insertRow : upsertRow;
  const parent = { exerciseId: fields.id };
  return [
    written(TABLE_NAME.Exercises, fields),
    ...setChanges(TABLE_NAME.ExerciseSets, parent, { sets: placed(sets), stored }),
  ];
};

/** A new own exercise with its sets (requirements 4.6). It destroys nothing, so it has no inverse. */
export const applyCreateExercise: Applier<typeof COMMAND_KIND.CreateExercise> = (model, command) =>
  model.getExercise(command.payload.id) === null
    ? (putRefusal(knownGroups(model), command.payload) ?? applied(formChanges(command, [])))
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
    putRefusal(groups, command.payload) ??
    applied(formChanges(command, model.getExerciseSets(exercise.id)))
  );
};
