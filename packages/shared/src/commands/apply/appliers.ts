import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import { applyArchiveCatalogExercise, applyUnarchiveCatalogExercise } from './apply-archive';
import {
  applyResetCatalogExercise,
  applyRestoreCatalogExercise,
  applySaveCatalogExercise,
} from './apply-catalog-edits';
import { applyDeleteExercise, applyRestoreExercise } from './apply-delete-exercise';
import { applyCreateExercise, applySaveExercise } from './apply-exercise-form';
import type { Applier } from './apply-result';
import { applyUpdateSettings } from './apply-update-settings';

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
  [COMMAND_KIND.ArchiveCatalogExercise]: applyArchiveCatalogExercise,
  [COMMAND_KIND.UnarchiveCatalogExercise]: applyUnarchiveCatalogExercise,
};
