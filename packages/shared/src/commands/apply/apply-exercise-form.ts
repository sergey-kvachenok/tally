import type { Exercise } from '../../model/exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { applied, deleteRow, refuse, upsertRow } from './row-change-builders';

type FormCommand = CommandOf<typeof COMMAND_KIND.CreateExercise | typeof COMMAND_KIND.SaveExercise>;

/**
 * The exercise and every set of the form as whole rows, changed or not: a command says all of what it
 * leaves, so it does not depend on an earlier one the server refused (decisions/offline.md, "The user
 * decides about a refusal").
 */
const formRows = (
  { userId }: ReadModel,
  command: FormCommand,
  { workoutCount }: Pick<Exercise, 'workoutCount'>,
): readonly RowChange[] => {
  const { sets, ...fields } = command.payload;
  return [
    upsertRow(TABLE_NAME.Exercises, { ...fields, userId, workoutCount }, command),
    ...sets.map((set, position) =>
      upsertRow(
        TABLE_NAME.ExerciseSets,
        { ...set, userId, exerciseId: fields.id, position },
        command,
      ),
    ),
  ];
};

/** A new own exercise with its sets (requirements 4.6). It destroys nothing, so it has no inverse. */
export const applyCreateExercise: Applier<typeof COMMAND_KIND.CreateExercise> = (model, command) =>
  model.getExercise(command.payload.id) === null
    ? applied(formRows(model, command, { workoutCount: 0 }))
    : refuse(REFUSAL_REASON.ExerciseExists);

/**
 * The form of an own exercise saved (requirements 4.7): the exercise and its sets become the form's;
 * a set the form has no more goes. The requirements give it no «Отменить», so it has no inverse.
 */
export const applySaveExercise: Applier<typeof COMMAND_KIND.SaveExercise> = (model, command) => {
  const exercise = model.getExercise(command.payload.id);
  if (exercise === null) return refuse(REFUSAL_REASON.ExerciseNotFound);
  const kept = new Set(command.payload.sets.map(({ id }) => id));
  const gone = model.getExerciseSets(exercise.id).filter(({ id }) => !kept.has(id));
  return applied([
    ...gone.map(({ id }) => deleteRow(TABLE_NAME.ExerciseSets, id, command)),
    ...formRows(model, command, exercise),
  ]);
};
