import { COMMAND_KIND, COMMAND_SPECS } from '../vocabulary';
import { addExercisePayloadSchema } from './add-exercise';
import { addNotePayloadSchema } from './add-note';
import { addSetPayloadSchema } from './add-set';
import { claimWorkoutPayloadSchema } from './claim-workout';
import { discardWorkoutPayloadSchema } from './discard-workout';
import { editNotePayloadSchema } from './edit-note';
import { editSetPayloadSchema } from './edit-set';
import { editWorkoutPayloadSchema } from './edit-workout';
import { finishWorkoutPayloadSchema } from './finish-workout';
import { logSetPayloadSchema } from './log-set';
import { logUiEventPayloadSchema } from './log-ui-event';
import { markSetsPayloadSchema } from './mark-sets';
import { noteRefPayloadSchema } from './note-ref';
import { reorderExercisePayloadSchema } from './reorder-exercise';
import { replaceExercisePayloadSchema } from './replace-exercise';
import { restoreSetPayloadSchema } from './restore-set';
import { setDraftPayloadSchema } from './set-draft';
import { setRefPayloadSchema } from './set-ref';
import { setRpePayloadSchema } from './set-rpe';
import { setSetTypePayloadSchema } from './set-set-type';
import { skipExercisePayloadSchema } from './skip-exercise';
import { startSetPayloadSchema } from './start-set';
import { startWorkoutPayloadSchema } from './start-workout';
import { unlogSetPayloadSchema } from './unlog-set';
import { updateSettingsPayloadSchema } from './update-settings';
import { upsertExercisePayloadSchema } from './upsert-exercise';
import { workoutExerciseRefPayloadSchema } from './workout-exercise-ref';
import { workoutRefPayloadSchema } from './workout-ref';

// Payload schema per implemented kind. A kind joins the typed union by one row here, one
// applier in APPLIERS and one describer in DESCRIBERS; the type system refuses a missing one.

export const COMMAND_PAYLOADS = {
  [COMMAND_KIND.StartWorkout]: startWorkoutPayloadSchema,
  [COMMAND_KIND.DiscardWorkout]: discardWorkoutPayloadSchema,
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
  [COMMAND_KIND.EditWorkout]: editWorkoutPayloadSchema,
  [COMMAND_KIND.SetSetType]: setSetTypePayloadSchema,
  [COMMAND_KIND.SetRpe]: setRpePayloadSchema,
  [COMMAND_KIND.MarkSetsNotDone]: markSetsPayloadSchema,
  [COMMAND_KIND.MarkSetsPending]: markSetsPayloadSchema,
  [COMMAND_KIND.AddExercise]: addExercisePayloadSchema,
  [COMMAND_KIND.RemoveExercise]: workoutExerciseRefPayloadSchema,
  [COMMAND_KIND.ReplaceExercise]: replaceExercisePayloadSchema,
  [COMMAND_KIND.SkipExercise]: skipExercisePayloadSchema,
  [COMMAND_KIND.UnskipExercise]: workoutExerciseRefPayloadSchema,
  [COMMAND_KIND.ReorderExercise]: reorderExercisePayloadSchema,
  [COMMAND_KIND.AddNote]: addNotePayloadSchema,
  [COMMAND_KIND.EditNote]: editNotePayloadSchema,
  [COMMAND_KIND.DeleteNote]: noteRefPayloadSchema,
  [COMMAND_KIND.UpsertExercise]: upsertExercisePayloadSchema,
  [COMMAND_KIND.SetDraft]: setDraftPayloadSchema,
  [COMMAND_KIND.ActivateRow]: setRefPayloadSchema,
} as const;

export type ImplementedKind = keyof typeof COMMAND_PAYLOADS;
export const IMPLEMENTED_KINDS = Object.keys(COMMAND_PAYLOADS) as readonly ImplementedKind[];

/** Implemented kinds with a SQL applier: all but the local ones (SetDraft, ActivateRow). */
export const SERVER_KINDS: readonly ImplementedKind[] = IMPLEMENTED_KINDS.filter(
  (kind) => !COMMAND_SPECS[kind].local,
);

export const isImplementedKind = (kind: string): kind is ImplementedKind =>
  Object.hasOwn(COMMAND_PAYLOADS, kind);
