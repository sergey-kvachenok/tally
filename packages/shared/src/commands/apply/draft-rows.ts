import { TABLE_NAME } from '../../model/table-name';
import { DRAFT_VALUE_KEYS, type DraftValues, type WorkoutDraft } from '../../model/workout-draft';
import type { Command, CommandOf } from '../command';
import type { COMMAND_KIND } from '../vocabulary';
import type { ApplyResult, Clock } from './apply-result';
import { checkSetWorkoutOpen, findCard, findSet, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { applied, deleteRow, newRowClocks, upsertRow } from './row-change-builders';

// The phone-only active-row draft (workout_drafts, one row per workout): written by the local
// commands ActivateRow and SetDraft, cleared by the commands that log or remove its row.

type DraftCommand = CommandOf<typeof COMMAND_KIND.ActivateRow | typeof COMMAND_KIND.SetDraft>;
type DraftPatch = { readonly [K in keyof DraftValues]?: WorkoutDraft[K] };

const EMPTY_DRAFT: { [K in keyof DraftValues]: WorkoutDraft[K] } = {
  weightKg: null,
  reps: null,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: null,
  inputValue: null,
};

/** The draft values a payload names (and only those). */
export const draftPatchOf = (payload: Readonly<Record<string, unknown>>): DraftPatch =>
  Object.fromEntries(
    DRAFT_VALUE_KEYS.filter((key) => key in payload).map((key) => [key, payload[key]]),
  );

/** The row becomes the active one; values typed into it before survive, a new row starts empty. */
export const draftResult = (
  model: ReadModel,
  command: DraftCommand,
  clock: Clock,
  patch: DraftPatch,
): ApplyResult => {
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  const closed = checkSetWorkoutOpen(model, set);
  if (closed !== null) return closed;
  const card = findCard(model, set.workoutExerciseId);
  if (isRefusal(card)) return card;
  const current = model.getWorkoutDraft(card.workoutId);
  const kept = current?.setId === set.id ? current : null;
  const values = Object.fromEntries(DRAFT_VALUE_KEYS.map((key) => [key, kept?.[key] ?? null]));
  const row: WorkoutDraft = {
    ...EMPTY_DRAFT,
    ...values,
    ...patch,
    id: card.workoutId,
    userId: model.userId,
    workoutExerciseId: card.id,
    setId: set.id,
    ...newRowClocks(command, clock),
  };
  return applied([upsertRow(TABLE_NAME.WorkoutDrafts, row, command)]);
};

/** Deletes a workout's draft when it points at a row the command logs or removes. */
export const clearDraft = (
  model: ReadModel,
  command: Command,
  workoutId: string,
  pointsAtRemoved: (draft: WorkoutDraft) => boolean = () => true,
): RowChange[] => {
  const draft = model.getWorkoutDraft(workoutId);
  return draft !== null && pointsAtRemoved(draft)
    ? [deleteRow(TABLE_NAME.WorkoutDrafts, draft.id, command)]
    : [];
};
