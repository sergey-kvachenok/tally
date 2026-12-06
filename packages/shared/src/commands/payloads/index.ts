import { COMMAND_KIND } from '../vocabulary';
import { addSetPayloadSchema } from './add-set';
import { claimWorkoutPayloadSchema } from './claim-workout';
import { editSetPayloadSchema } from './edit-set';
import { finishWorkoutPayloadSchema } from './finish-workout';
import { logSetPayloadSchema } from './log-set';
import { logUiEventPayloadSchema } from './log-ui-event';
import { restoreSetPayloadSchema } from './restore-set';
import { setRefPayloadSchema } from './set-ref';
import { startSetPayloadSchema } from './start-set';
import { startWorkoutPayloadSchema } from './start-workout';
import { unlogSetPayloadSchema } from './unlog-set';
import { updateSettingsPayloadSchema } from './update-settings';
import { workoutRefPayloadSchema } from './workout-ref';

// Payload schema per implemented kind. A kind joins the typed union by one row here, one
// applier in APPLIERS and one describer in DESCRIBERS; the type system refuses a missing one.

export const COMMAND_PAYLOADS = {
  [COMMAND_KIND.StartWorkout]: startWorkoutPayloadSchema,
  [COMMAND_KIND.DiscardWorkout]: workoutRefPayloadSchema,
  [COMMAND_KIND.ClaimWorkout]: claimWorkoutPayloadSchema,
  [COMMAND_KIND.FinishWorkout]: finishWorkoutPayloadSchema,
  [COMMAND_KIND.ReopenWorkout]: workoutRefPayloadSchema,
  [COMMAND_KIND.LogSet]: logSetPayloadSchema,
  [COMMAND_KIND.UnlogSet]: unlogSetPayloadSchema,
  [COMMAND_KIND.EditSet]: editSetPayloadSchema,
  [COMMAND_KIND.StartSet]: startSetPayloadSchema,
  [COMMAND_KIND.AddSet]: addSetPayloadSchema,
  [COMMAND_KIND.DeleteSet]: setRefPayloadSchema,
  [COMMAND_KIND.RestoreSet]: restoreSetPayloadSchema,
  [COMMAND_KIND.LogUiEvent]: logUiEventPayloadSchema,
  [COMMAND_KIND.UpdateSettings]: updateSettingsPayloadSchema,
} as const;

export type ImplementedKind = keyof typeof COMMAND_PAYLOADS;
export const IMPLEMENTED_KINDS = Object.keys(COMMAND_PAYLOADS) as readonly ImplementedKind[];

export const isImplementedKind = (kind: string): kind is ImplementedKind =>
  Object.hasOwn(COMMAND_PAYLOADS, kind);
