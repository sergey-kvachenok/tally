import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import { applyActivateRow } from './apply-activate-row';
import { applyAddExercise } from './apply-add-exercise';
import { applyAddNote } from './apply-add-note';
import { applyAddSet } from './apply-add-set';
import { applyClaimWorkout } from './apply-claim-workout';
import { applyDeleteSet } from './apply-delete-set';
import { applyDeleteNote } from './apply-delete-note';
import { applyDiscardWorkout } from './apply-discard-workout';
import { applyEditNote } from './apply-edit-note';
import { applyEditSet } from './apply-edit-set';
import { applyEditWorkout } from './apply-edit-workout';
import { applyFinishWorkout } from './apply-finish-workout';
import { applyLogSet } from './apply-log-set';
import { applyLogUiEvent } from './apply-log-ui-event';
import { applyMarkSetsNotDone } from './apply-mark-sets-not-done';
import { applyMarkSetsPending } from './apply-mark-sets-pending';
import { applyRemoveExercise } from './apply-remove-exercise';
import { applyReopenWorkout } from './apply-reopen-workout';
import { applyReorderExercise } from './apply-reorder-exercise';
import { applyReplaceExercise } from './apply-replace-exercise';
import { applyRestoreSet } from './apply-restore-set';
import type { Applier } from './apply-result';
import { applySetDraft } from './apply-set-draft';
import { applySetRpe } from './apply-set-rpe';
import { applySetSetType } from './apply-set-set-type';
import { applySkipExercise } from './apply-skip-exercise';
import { applyStartSet } from './apply-start-set';
import { applyStartWorkout } from './apply-start-workout';
import { applyUnlogSet } from './apply-unlog-set';
import { applyUnskipExercise } from './apply-unskip-exercise';
import { applyUpdateSettings } from './apply-update-settings';
import { applyUpsertExercise } from './apply-upsert-exercise';

/** Applier per implemented kind; the mapped type refuses a kind without one. */
export const APPLIERS: { readonly [K in ImplementedKind]: Applier<K> } = {
  [COMMAND_KIND.StartWorkout]: applyStartWorkout,
  [COMMAND_KIND.DiscardWorkout]: applyDiscardWorkout,
  [COMMAND_KIND.ClaimWorkout]: applyClaimWorkout,
  [COMMAND_KIND.FinishWorkout]: applyFinishWorkout,
  [COMMAND_KIND.ReopenWorkout]: applyReopenWorkout,
  [COMMAND_KIND.LogSet]: applyLogSet,
  [COMMAND_KIND.UnlogSet]: applyUnlogSet,
  [COMMAND_KIND.EditSet]: applyEditSet,
  [COMMAND_KIND.StartSet]: applyStartSet,
  [COMMAND_KIND.AddSet]: applyAddSet,
  [COMMAND_KIND.DeleteSet]: applyDeleteSet,
  [COMMAND_KIND.RestoreSet]: applyRestoreSet,
  [COMMAND_KIND.LogUiEvent]: applyLogUiEvent,
  [COMMAND_KIND.UpdateSettings]: applyUpdateSettings,
  [COMMAND_KIND.EditWorkout]: applyEditWorkout,
  [COMMAND_KIND.SetSetType]: applySetSetType,
  [COMMAND_KIND.SetRpe]: applySetRpe,
  [COMMAND_KIND.MarkSetsNotDone]: applyMarkSetsNotDone,
  [COMMAND_KIND.MarkSetsPending]: applyMarkSetsPending,
  [COMMAND_KIND.AddExercise]: applyAddExercise,
  [COMMAND_KIND.RemoveExercise]: applyRemoveExercise,
  [COMMAND_KIND.ReplaceExercise]: applyReplaceExercise,
  [COMMAND_KIND.SkipExercise]: applySkipExercise,
  [COMMAND_KIND.UnskipExercise]: applyUnskipExercise,
  [COMMAND_KIND.ReorderExercise]: applyReorderExercise,
  [COMMAND_KIND.AddNote]: applyAddNote,
  [COMMAND_KIND.EditNote]: applyEditNote,
  [COMMAND_KIND.DeleteNote]: applyDeleteNote,
  [COMMAND_KIND.UpsertExercise]: applyUpsertExercise,
  [COMMAND_KIND.SetDraft]: applySetDraft,
  [COMMAND_KIND.ActivateRow]: applyActivateRow,
};
