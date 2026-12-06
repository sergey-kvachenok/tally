import { TABLE_NAME } from '../../model/table-name';
import type { WorkoutDraft } from '../../model/workout-draft';
import type { CommandOf } from '../command';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier, ApplyResult, Clock } from './apply-result';
import { checkSetWorkoutOpen, findCard, findSet, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import { applied, newRowClocks, upsertRow } from './row-change-builders';

// The local commands of the active row (phone-only workout_drafts, one row per workout). They
// go through dispatch so voice and notifications reach them, never into the outbox, and have
// no inverse: a draft is not data until "✓".

type DraftCommand = CommandOf<typeof COMMAND_KIND.ActivateRow | typeof COMMAND_KIND.SetDraft>;
type DraftValues = { readonly weightKg?: number | null; readonly reps?: number | null };

/** The row becomes the active one; values typed into it before survive, a new row starts empty. */
const draftResult = (
  model: ReadModel,
  command: DraftCommand,
  clock: Clock,
  values: DraftValues,
): ApplyResult => {
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  const closed = checkSetWorkoutOpen(model, set);
  if (closed !== null) return closed;
  const card = findCard(model, set.workoutExerciseId);
  if (isRefusal(card)) return card;
  const current = model.getWorkoutDraft(card.workoutId);
  const kept = current?.setId === set.id ? current : null;
  const row: WorkoutDraft = {
    id: card.workoutId,
    userId: model.userId,
    workoutExerciseId: card.id,
    setId: set.id,
    weightKg: values.weightKg === undefined ? (kept?.weightKg ?? null) : values.weightKg,
    reps: values.reps === undefined ? (kept?.reps ?? null) : values.reps,
    ...newRowClocks(command, clock),
  };
  return applied([upsertRow(TABLE_NAME.WorkoutDrafts, row, command)]);
};

/** "Next", tap on a row: the active row moves. */
export const applyActivateRow: Applier<typeof COMMAND_KIND.ActivateRow> = (model, command, clock) =>
  draftResult(model, command, clock, {});

/** Values typed or spoken into the active row; only the given fields change. */
export const applySetDraft: Applier<typeof COMMAND_KIND.SetDraft> = (model, command, clock) =>
  draftResult(model, command, clock, command.payload);
