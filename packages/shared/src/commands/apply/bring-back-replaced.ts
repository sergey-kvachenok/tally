import type { Note } from '../../model/note';
import { TABLE_NAME } from '../../model/table-name';
import type { Workout, WorkoutExercise } from '../../model/workout';
import { REPLACED_UNDO } from '../../model/workout-constants';
import type { WorkoutDraft } from '../../model/workout-draft';
import type { CommandOf } from '../command';
import type { ReplacedRestore, ReplacedWorkout } from '../payloads/replaced-workout';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Clock } from './apply-result';
import { liveExerciseId } from './card-lookups';
import { cardNoteChanges, cardNoteOf } from './card-rows';
import { isRefusal } from './lookups';
import { pendingSetRow } from './pending-set';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { isLater, newRowClocks, refuse, updateRow, upsertRow } from './row-change-builders';

// "Undo" of "Start new" (decisions/commands.md): the replaced workout runs again on the
// undoing device unless a later finish stands (lifecycleTs). Reopen: it is reopened, nothing
// else is written. Restore: it is made again from the snapshot, or reopened when another
// phone's set brought it back; either way what it lacks
// returns (missing cards after its cards in their old order, a taken set number moves the set
// last, a snapshot note only where none is), what was written meanwhile stays.

type Discard = CommandOf<typeof COMMAND_KIND.DiscardWorkout>;
type Card = ReplacedRestore['cards'][number];
type Ctx = { readonly model: ReadModel; readonly command: Discard; readonly clock: Clock };

/** Pending set rows of a card the model lacks, numbered after the card's own when taken. */
const missingSets = (ctx: Ctx, cardId: string, card: Card): RowChange[] => {
  const { model, command, clock } = ctx;
  const taken = model.getSetsOfExercise(cardId).map((set) => set.setNo);
  return card.sets
    .filter((set) => model.getSet(set.id) === null)
    .map(({ id, ...plan }) => {
      const setNo = taken.includes(plan.setNo) ? Math.max(...taken) + 1 : plan.setNo;
      taken.push(setNo);
      const row = pendingSetRow(model, command, clock, {
        id,
        workoutExerciseId: cardId,
        plan: { ...plan, setNo },
      });
      return upsertRow(TABLE_NAME.Sets, row, command);
    });
};

/** A card made again at `position` with its live exercise, or why not. */
const newCard = (ctx: Ctx, workoutId: string, card: Card, position: number) => {
  const exerciseId = liveExerciseId(ctx.model, card.exerciseId);
  if (typeof exerciseId !== 'string') return exerciseId;
  const from = card.replacedFromExerciseId;
  const replacedFrom = from === null ? null : liveExerciseId(ctx.model, from);
  if (replacedFrom !== null && typeof replacedFrom !== 'string') return replacedFrom;
  const row: WorkoutExercise = {
    id: card.workoutExerciseId,
    userId: ctx.model.userId,
    workoutId,
    exerciseId,
    position,
    plannedPosition: card.plannedPosition,
    status: card.status,
    skipReason: card.skipReason,
    skippedAt: card.skippedAt,
    restSec: card.restSec,
    supersetGroupId: card.supersetGroupId,
    replacedFromExerciseId: replacedFrom,
    ...newRowClocks(ctx.command, ctx.clock),
  };
  return row;
};

/** The rows of one card of the snapshot; `added` when the card itself came back. */
const cardChanges = (ctx: Ctx, workoutId: string, card: Card, position: number) => {
  const existing = ctx.model.getWorkoutExercise(card.workoutExerciseId);
  if (existing !== null && existing.workoutId !== workoutId) {
    return refuse(REFUSAL_REASON.WorkoutExerciseMismatch);
  }
  const row = existing ?? newCard(ctx, workoutId, card, position);
  if (isRefusal(row)) return row;
  const { model, command, clock } = ctx;
  const hasNote = existing !== null && cardNoteOf(model, existing) !== null;
  const note = hasNote || card.note === null || model.getNote(card.note.noteId) !== null;
  return {
    changes: [
      ...(existing === null ? [upsertRow(TABLE_NAME.WorkoutExercises, row, command)] : []),
      ...missingSets(ctx, row.id, card),
      ...cardNoteChanges(model, command, clock, row, note ? null : card.note),
    ],
    added: existing === null,
  };
};

/** The workout row: made again from the snapshot, or reopened on this device unless newer. */
const workoutChanges = (ctx: Ctx, replaced: ReplacedWorkout): RowChange[] => {
  const { model, command, clock } = ctx;
  const current = model.getWorkout(replaced.workoutId);
  if (current !== null) {
    // Reopening yields to a later lifecycle write (another phone's finish), whatever the kind:
    // the undo still discards the new workout, and a restore still brings back the cards,
    // sets and notes the workout lacks; it stays as that finish left it.
    const yields = isLater(current.lifecycleTs, command.clientTs);
    const reopen = {
      finishedAt: null,
      finishKind: null,
      activeDeviceId: command.deviceId,
      lifecycleTs: command.clientTs,
    };
    return yields ? [] : [updateRow(TABLE_NAME.Workouts, replaced.workoutId, reopen, command)];
  }
  // A reopen of a missing workout was refused before (bringBackReplaced).
  if (replaced.kind === REPLACED_UNDO.Reopen) return [];
  const row: Workout = {
    id: replaced.workoutId,
    userId: model.userId,
    ...replaced.workout,
    finishedAt: null,
    finishKind: null,
    lifecycleTs: command.clientTs,
    activeDeviceId: command.deviceId,
    deletedAt: null,
    ...newRowClocks(command, clock),
  };
  return [upsertRow(TABLE_NAME.Workouts, row, command)];
};

/** The workout note (only where the workout has none) and the draft the model lacks. */
const extraChanges = (ctx: Ctx, replaced: ReplacedRestore): RowChange[] => {
  const { model, command, clock } = ctx;
  const existing = model.getNotesOfWorkout(replaced.workoutId);
  const hasNote = existing.some((note) => note.workoutExerciseId === null);
  const notes = replaced.notes
    .filter((note) => !hasNote && model.getNote(note.noteId) === null)
    .map((note) => {
      const row: Note = {
        id: note.noteId,
        userId: model.userId,
        workoutId: replaced.workoutId,
        workoutExerciseId: null,
        text: note.text,
        ...newRowClocks(command, clock),
      };
      return upsertRow(TABLE_NAME.Notes, row, command);
    });
  const { draft } = replaced;
  if (draft === null || model.getWorkoutDraft(replaced.workoutId) !== null) return notes;
  const row: WorkoutDraft = {
    ...draft,
    id: replaced.workoutId,
    userId: model.userId,
    ...newRowClocks(command, clock),
  };
  return [...notes, upsertRow(TABLE_NAME.WorkoutDrafts, row, command)];
};

/** Cards of a restore after the workout's own, or the first refusal. */
const cardsChanges = (ctx: Ctx, replaced: ReplacedRestore): RowChange[] | ApplyRefusal => {
  const changes: RowChange[] = [];
  let position = ctx.model.getExercisesOfWorkout(replaced.workoutId).length;
  for (const card of replaced.cards) {
    const result = cardChanges(ctx, replaced.workoutId, card, position);
    if (isRefusal(result)) return result;
    changes.push(...result.changes);
    if (result.added) position += 1;
  }
  return changes;
};

/**
 * The rows that make the replaced workout run again, or why not: another running workout
 * (`active_workout_exists`, never two), the workout gone (reopen) or in the trash, a card of
 * it now in another workout, an exercise gone. The discarded workout is not counted as running.
 */
export const bringBackReplaced = (
  model: ReadModel,
  command: Discard,
  clock: Clock,
  replaced: ReplacedWorkout,
): RowChange[] | ApplyRefusal => {
  const active = model.getActiveWorkout(model.userId)?.id ?? replaced.workoutId;
  if (active !== replaced.workoutId && active !== command.payload.workoutId) {
    return refuse(REFUSAL_REASON.ActiveWorkoutExists);
  }
  const current = model.getWorkout(replaced.workoutId);
  const gone = current === null && replaced.kind === REPLACED_UNDO.Reopen;
  if (gone || (current !== null && current.deletedAt !== null)) {
    return refuse(REFUSAL_REASON.WorkoutNotFound);
  }

  const ctx = { model, command, clock };
  const workout = workoutChanges(ctx, replaced);
  if (replaced.kind === REPLACED_UNDO.Reopen) return workout;
  const cards = cardsChanges(ctx, replaced);
  if (isRefusal(cards)) return cards;
  return [...workout, ...cards, ...extraChanges(ctx, replaced)];
};
