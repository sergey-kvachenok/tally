import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import {
  applyArchiveExercise,
  applyRearchiveExercise,
  applyUnarchiveExercise,
} from './apply-archive';
import {
  applyResetCatalogExercise,
  applyRestoreCatalogExercise,
  applySaveCatalogExercise,
} from './apply-catalog-edits';
import { applyDeleteExercise, applyRestoreExercise } from './apply-delete-exercise';
import { applyCreateExercise, applySaveExercise } from './apply-exercise-form';
import {
  applyArchiveGroup,
  applyCreateGroup,
  applyOrderGroups,
  applyRenameGroup,
  applyUnarchiveGroup,
} from './apply-groups';
import type { Applier } from './apply-result';
import { applyUpdateSettings } from './apply-update-settings';
import {
  applyAddWorkoutExercise,
  applyChangeWorkoutWeightStep,
  applyStartWorkout,
} from './apply-workout';
import { applyCancelWorkout, applyFinishWorkout, applyRestoreWorkout } from './apply-workout-end';
import {
  applyAddWorkoutSet,
  applyCompleteWorkoutSet,
  applyDeleteWorkoutSet,
  applyEditWorkoutSet,
  applyRestoreWorkoutSet,
} from './apply-workout-sets';

/** Applier per implemented kind; the mapped type refuses a kind without one. */
export const APPLIERS: { readonly [K in ImplementedKind]: Applier<K> } = {
  [COMMAND_KIND.UpdateSettings]: applyUpdateSettings,
  [COMMAND_KIND.CreateExercise]: applyCreateExercise,
  [COMMAND_KIND.SaveExercise]: applySaveExercise,
  [COMMAND_KIND.DeleteExercise]: applyDeleteExercise,
  [COMMAND_KIND.RestoreExercise]: applyRestoreExercise,
  [COMMAND_KIND.SaveCatalogExercise]: applySaveCatalogExercise,
  [COMMAND_KIND.ResetCatalogExercise]: applyResetCatalogExercise,
  [COMMAND_KIND.RestoreCatalogExercise]: applyRestoreCatalogExercise,
  [COMMAND_KIND.ArchiveExercise]: applyArchiveExercise,
  [COMMAND_KIND.UnarchiveExercise]: applyUnarchiveExercise,
  [COMMAND_KIND.RearchiveExercise]: applyRearchiveExercise,
  [COMMAND_KIND.CreateGroup]: applyCreateGroup,
  [COMMAND_KIND.RenameGroup]: applyRenameGroup,
  [COMMAND_KIND.ArchiveGroup]: applyArchiveGroup,
  [COMMAND_KIND.UnarchiveGroup]: applyUnarchiveGroup,
  [COMMAND_KIND.OrderGroups]: applyOrderGroups,
  [COMMAND_KIND.StartWorkout]: applyStartWorkout,
  [COMMAND_KIND.FinishWorkout]: applyFinishWorkout,
  [COMMAND_KIND.CancelWorkout]: applyCancelWorkout,
  [COMMAND_KIND.RestoreWorkout]: applyRestoreWorkout,
  [COMMAND_KIND.AddWorkoutExercise]: applyAddWorkoutExercise,
  [COMMAND_KIND.ChangeWorkoutWeightStep]: applyChangeWorkoutWeightStep,
  [COMMAND_KIND.AddWorkoutSet]: applyAddWorkoutSet,
  [COMMAND_KIND.EditWorkoutSet]: applyEditWorkoutSet,
  [COMMAND_KIND.CompleteWorkoutSet]: applyCompleteWorkoutSet,
  [COMMAND_KIND.DeleteWorkoutSet]: applyDeleteWorkoutSet,
  [COMMAND_KIND.RestoreWorkoutSet]: applyRestoreWorkoutSet,
};
