import { TABLE_NAME } from '../../model/table-name';
import type { WorkoutExercise } from '../../model/workout';
import { SET_STATUS } from '../../model/workout-constants';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Applier } from './apply-result';
import {
  type CardInWorkout,
  checkNewCardSets,
  findCardInWorkout,
  liveExerciseId,
} from './card-lookups';
import { cardContentOf, cardNoteChanges, cardNoteOf, cardSetChanges } from './card-rows';
import { clearDraft } from './draft-rows';
import { checkNotWrittenLater, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import {
  applied,
  deleteRow,
  newRowClocks,
  refuse,
  updateRow,
  upsertRow,
} from './row-change-builders';

type Replace = CommandOf<typeof COMMAND_KIND.ReplaceExercise>;
type Checked = CardInWorkout & { readonly exerciseId: string; readonly running: boolean };

/** The old card, the new card's live exercise, and whether the new card may take its place. */
const checkReplace = (model: ReadModel, command: Replace): Checked | ApplyRefusal => {
  const p = command.payload;
  const found = findCardInWorkout(model, p.workoutExerciseId);
  if (isRefusal(found)) return found;
  const exerciseId = liveExerciseId(model, p.card.exerciseId);
  if (typeof exerciseId !== 'string') return exerciseId;
  const running = found.workout.finishedAt === null;
  if (!running && (p.card.sets.length > 0 || p.card.note !== null)) {
    return refuse(REFUSAL_REASON.InvalidPayload);
  }
  const old = model.getSetsOfExercise(found.card.id);
  if (running && old.some((set) => set.status === SET_STATUS.Done)) {
    return refuse(REFUSAL_REASON.WorkoutExerciseHasDoneSets);
  }
  const note = cardNoteOf(model, found.card);
  const removed = running ? [...old, ...(note === null ? [] : [note])] : [];
  const later = checkNotWrittenLater(command, [found.card, ...removed]);
  if (later !== null) return later;
  if (model.getWorkoutExercise(p.card.workoutExerciseId) !== null) {
    return refuse(REFUSAL_REASON.WorkoutExerciseExists);
  }
  if (p.card.supersetGroupId !== null) return refuse(REFUSAL_REASON.SupersetGroupNotFound);
  if (p.card.note !== null && model.getNote(p.card.note.noteId) !== null) {
    return refuse(REFUSAL_REASON.NoteExists);
  }
  const refused = checkNewCardSets(model, p.card.sets);
  return refused ?? { ...found, exerciseId, running };
};

/** Running: the old card's sets and note go. Finished: they move to the new card. */
const oldCardChanges = (
  model: ReadModel,
  command: Replace,
  old: WorkoutExercise,
  running: boolean,
  newId: string,
): RowChange[] => {
  const sets = model.getSetsOfExercise(old.id);
  const note = cardNoteOf(model, old);
  const moved = { workoutExerciseId: newId };
  return running
    ? [
        ...(note === null ? [] : [deleteRow(TABLE_NAME.Notes, note.id, command)]),
        ...sets.map((set) => deleteRow(TABLE_NAME.Sets, set.id, command)),
        ...clearDraft(model, command, old.workoutId, (d) => d.workoutExerciseId === old.id),
      ]
    : [
        ...(note === null ? [] : [updateRow(TABLE_NAME.Notes, note.id, moved, command)]),
        ...sets.map((set) => updateRow(TABLE_NAME.Sets, set.id, moved, command)),
      ];
};

/**
 * "Replace": a new card takes the old card's place. replacedFrom keeps the exercise the place
 * first had and clears when it returns to it, so the inverse (the old card replacing the new
 * one) restores it field for field. Running workout: the old card goes with its sets and note
 * (never over done sets: the screen adds a card after it instead); finished workout (fixing
 * history): its sets and note move to the new card. The old card's id is gone, so a set logged
 * on it elsewhere brings it back (findOrRestoreSet) above the new one.
 */
export const applyReplaceExercise: Applier<typeof COMMAND_KIND.ReplaceExercise> = (
  model,
  command,
  clock,
) => {
  const checked = checkReplace(model, command);
  if (isRefusal(checked)) return checked;
  const { card: old, exerciseId, running } = checked;
  const { workoutExerciseId: newId, sets, note, ...fields } = command.payload.card;
  const original = old.replacedFromExerciseId ?? old.exerciseId;
  const card: WorkoutExercise = {
    id: newId,
    userId: model.userId,
    ...fields,
    exerciseId,
    workoutId: old.workoutId,
    position: old.position,
    replacedFromExerciseId: exerciseId === original ? null : original,
    ...newRowClocks(command, clock),
  };
  const inverse = cardContentOf(model, old, running);
  const changes = [
    upsertRow(TABLE_NAME.WorkoutExercises, card, command),
    ...oldCardChanges(model, command, old, running, newId),
    deleteRow(TABLE_NAME.WorkoutExercises, old.id, command),
    ...cardSetChanges(model, command, clock, newId, sets),
    ...cardNoteChanges(model, command, clock, card, note),
  ];
  return applied(changes, {
    kind: COMMAND_KIND.ReplaceExercise,
    payload: {
      workoutExerciseId: newId,
      card: inverse,
    },
  });
};
