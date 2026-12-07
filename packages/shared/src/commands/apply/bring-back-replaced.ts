import type { Note } from '../../model/note';
import { TABLE_NAME } from '../../model/table-name';
import type { Workout, WorkoutExercise } from '../../model/workout';
import type { WorkoutDraft } from '../../model/workout-draft';
import type { CommandOf } from '../command';
import type { CardSet } from '../payloads/card-sets';
import type { ReplacedWorkout } from '../payloads/replaced-workout';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Clock } from './apply-result';
import { liveExerciseId } from './card-lookups';
import { cardNoteChanges, cardSetChanges } from './card-rows';
import { isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { newRowClocks, refuse, updateRow, upsertRow } from './row-change-builders';

// "Undo" of "Start new" (decisions/commands.md): the replaced workout runs again as it was.
// What is gone comes back from the snapshot; what another device wrote meanwhile stays (a
// workout brought back by a LogSet is reopened, its cards and sets are kept). Missing cards
// enter after the workout's cards in their old order; a set number taken moves the set last.

type Discard = CommandOf<typeof COMMAND_KIND.DiscardWorkout>;
type Card = ReplacedWorkout['cards'][number];
type Ctx = { readonly model: ReadModel; readonly command: Discard; readonly clock: Clock };

/** The sets of a card the model lacks, numbered after the card's own when taken. */
const missingSets = (ctx: Ctx, cardId: string, sets: readonly CardSet[]): CardSet[] => {
  const taken = ctx.model.getSetsOfExercise(cardId).map((set) => set.setNo);
  return sets
    .filter((set) => ctx.model.getSet(set.id) === null)
    .map((set) => {
      const setNo = taken.includes(set.setNo) ? Math.max(...taken) + 1 : set.setNo;
      taken.push(setNo);
      return { ...set, setNo };
    });
};

/** A card made again at `position` with its live exercise, or why not. */
const newCard = (
  ctx: Ctx,
  workoutId: string,
  card: Card,
  position: number,
): WorkoutExercise | ApplyRefusal => {
  const exerciseId = liveExerciseId(ctx.model, card.exerciseId);
  if (typeof exerciseId !== 'string') return exerciseId;
  const from = card.replacedFromExerciseId;
  const replacedFrom = from === null ? null : liveExerciseId(ctx.model, from);
  if (replacedFrom !== null && typeof replacedFrom !== 'string') return replacedFrom;
  return {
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
};

/** The rows of one card of the snapshot; `added` when the card itself came back. */
const cardChanges = (
  ctx: Ctx,
  workoutId: string,
  card: Card,
  position: number,
): { readonly changes: RowChange[]; readonly added: boolean } | ApplyRefusal => {
  const existing = ctx.model.getWorkoutExercise(card.workoutExerciseId);
  if (existing !== null && existing.workoutId !== workoutId) {
    return refuse(REFUSAL_REASON.WorkoutExerciseMismatch);
  }
  const row = existing ?? newCard(ctx, workoutId, card, position);
  if (isRefusal(row)) return row;
  const { model, command, clock } = ctx;
  const note = card.note !== null && model.getNote(card.note.noteId) === null ? card.note : null;
  return {
    changes: [
      ...(existing === null ? [upsertRow(TABLE_NAME.WorkoutExercises, row, command)] : []),
      ...cardSetChanges(model, command, clock, row.id, missingSets(ctx, row.id, card.sets)),
      ...cardNoteChanges(model, command, clock, row, note),
    ],
    added: existing === null,
  };
};

/** The workout row: made again running on this device, reopened, or kept running. */
const workoutChanges = (ctx: Ctx, replaced: ReplacedWorkout): RowChange[] => {
  const { model, command, clock } = ctx;
  const current = model.getWorkout(replaced.workoutId);
  if (current !== null) {
    return current.finishedAt === null
      ? []
      : [
          updateRow(
            TABLE_NAME.Workouts,
            current.id,
            { finishedAt: null, finishKind: null },
            command,
          ),
        ];
  }
  const row: Workout = {
    id: replaced.workoutId,
    userId: model.userId,
    ...replaced.workout,
    finishedAt: null,
    finishKind: null,
    activeDeviceId: command.deviceId,
    deletedAt: null,
    ...newRowClocks(command, clock),
  };
  return [upsertRow(TABLE_NAME.Workouts, row, command)];
};

/** The workout notes and the draft the model lacks. */
const extraChanges = (ctx: Ctx, replaced: ReplacedWorkout): RowChange[] => {
  const { model, command, clock } = ctx;
  const notes = replaced.notes
    .filter((note) => model.getNote(note.noteId) === null)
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

/**
 * The rows that make the replaced workout run again, or why not: another running workout
 * (`active_workout_exists`), the workout in the trash, a card of it now in another workout,
 * an exercise gone. The discarded workout is not counted as running.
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
  if (current !== null && current.deletedAt !== null) return refuse(REFUSAL_REASON.WorkoutNotFound);
  const ctx = { model, command, clock };
  const changes = workoutChanges(ctx, replaced);
  let position = current === null ? 0 : model.getExercisesOfWorkout(current.id).length;
  for (const card of replaced.cards) {
    const result = cardChanges(ctx, replaced.workoutId, card, position);
    if (isRefusal(result)) return result;
    changes.push(...result.changes);
    if (result.added) position += 1;
  }
  return [...changes, ...extraChanges(ctx, replaced)];
};
