import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import { applyAddSet } from './apply-add-set';
import { applyClaimWorkout } from './apply-claim-workout';
import { applyDeleteSet } from './apply-delete-set';
import { applyDiscardWorkout } from './apply-discard-workout';
import { applyEditSet } from './apply-edit-set';
import { applyFinishWorkout } from './apply-finish-workout';
import { applyLogSet } from './apply-log-set';
import { applyLogUiEvent } from './apply-log-ui-event';
import { applyReopenWorkout } from './apply-reopen-workout';
import { applyRestoreSet } from './apply-restore-set';
import type { Applier } from './apply-result';
import { applyStartSet } from './apply-start-set';
import { applyStartWorkout } from './apply-start-workout';
import { applyUnlogSet } from './apply-unlog-set';
import { applyUpdateSettings } from './apply-update-settings';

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
};
