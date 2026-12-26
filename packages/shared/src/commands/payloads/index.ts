import { COMMAND_KIND } from '../vocabulary';
import {
  archiveExercisePayloadSchema,
  rearchiveExercisePayloadSchema,
  unarchiveExercisePayloadSchema,
} from './archive-exercise';
import {
  catalogEditsPayloadSchema,
  resetCatalogExercisePayloadSchema,
  restoreCatalogExercisePayloadSchema,
} from './catalog-edits';
import { deleteExercisePayloadSchema, restoreExercisePayloadSchema } from './delete-exercise';
import { exerciseFormPayloadSchema } from './exercise-form';
import {
  archiveGroupPayloadSchema,
  createGroupPayloadSchema,
  orderGroupsPayloadSchema,
  renameGroupPayloadSchema,
  unarchiveGroupPayloadSchema,
} from './groups';
import { updateSettingsPayloadSchema } from './update-settings';
import {
  addWorkoutExercisePayloadSchema,
  addWorkoutSetPayloadSchema,
  cancelWorkoutPayloadSchema,
  changeWorkoutWeightStepPayloadSchema,
  completeWorkoutSetPayloadSchema,
  deleteWorkoutSetPayloadSchema,
  editWorkoutSetPayloadSchema,
  finishWorkoutPayloadSchema,
  restoreWorkoutPayloadSchema,
  restoreWorkoutSetPayloadSchema,
  startWorkoutPayloadSchema,
} from './workout';

// Payload schema per implemented kind. A kind joins the typed union by one row here and one
// applier in APPLIERS (the type system refuses a missing one), and, when its gesture has an «Отменить»,
// one describer in DESCRIBERS.

export const COMMAND_PAYLOADS = {
  [COMMAND_KIND.UpdateSettings]: updateSettingsPayloadSchema,
  [COMMAND_KIND.CreateExercise]: exerciseFormPayloadSchema,
  [COMMAND_KIND.SaveExercise]: exerciseFormPayloadSchema,
  [COMMAND_KIND.DeleteExercise]: deleteExercisePayloadSchema,
  [COMMAND_KIND.RestoreExercise]: restoreExercisePayloadSchema,
  [COMMAND_KIND.SaveCatalogExercise]: catalogEditsPayloadSchema,
  [COMMAND_KIND.ResetCatalogExercise]: resetCatalogExercisePayloadSchema,
  [COMMAND_KIND.RestoreCatalogExercise]: restoreCatalogExercisePayloadSchema,
  [COMMAND_KIND.ArchiveExercise]: archiveExercisePayloadSchema,
  [COMMAND_KIND.UnarchiveExercise]: unarchiveExercisePayloadSchema,
  [COMMAND_KIND.RearchiveExercise]: rearchiveExercisePayloadSchema,
  [COMMAND_KIND.CreateGroup]: createGroupPayloadSchema,
  [COMMAND_KIND.RenameGroup]: renameGroupPayloadSchema,
  [COMMAND_KIND.ArchiveGroup]: archiveGroupPayloadSchema,
  [COMMAND_KIND.UnarchiveGroup]: unarchiveGroupPayloadSchema,
  [COMMAND_KIND.OrderGroups]: orderGroupsPayloadSchema,
  [COMMAND_KIND.StartWorkout]: startWorkoutPayloadSchema,
  [COMMAND_KIND.FinishWorkout]: finishWorkoutPayloadSchema,
  [COMMAND_KIND.CancelWorkout]: cancelWorkoutPayloadSchema,
  [COMMAND_KIND.RestoreWorkout]: restoreWorkoutPayloadSchema,
  [COMMAND_KIND.AddWorkoutExercise]: addWorkoutExercisePayloadSchema,
  [COMMAND_KIND.ChangeWorkoutWeightStep]: changeWorkoutWeightStepPayloadSchema,
  [COMMAND_KIND.AddWorkoutSet]: addWorkoutSetPayloadSchema,
  [COMMAND_KIND.EditWorkoutSet]: editWorkoutSetPayloadSchema,
  [COMMAND_KIND.CompleteWorkoutSet]: completeWorkoutSetPayloadSchema,
  [COMMAND_KIND.DeleteWorkoutSet]: deleteWorkoutSetPayloadSchema,
  [COMMAND_KIND.RestoreWorkoutSet]: restoreWorkoutSetPayloadSchema,
} as const;

export type ImplementedKind = keyof typeof COMMAND_PAYLOADS;
export const IMPLEMENTED_KINDS = Object.keys(COMMAND_PAYLOADS) as readonly ImplementedKind[];
