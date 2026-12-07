import {
  EXERCISE_TYPE,
  type ExerciseType,
  SET_STATUS,
  SET_TYPE,
  WEIGHT_UNIT,
  type WeightUnit,
  WORKOUT_EXERCISE_STATUS,
} from '@tally/shared/model';
import type { LocalizedName } from '@tally/shared/i18n';

import type { AppState } from '@/lib/store/app-state';
import { setsOf } from '@/lib/store/views';

import { cardSummaryOf } from './card-summary';
import { placeholderOf, type SetValues } from './placeholders';
import type { RowRef } from './next-active';

// The selectors the feed's components subscribe through. Each returns a primitive, a stored
// row, or a small object of primitives / stable references compared shallowly
// (useAppStoreShallow), so a change re-renders only the components whose slice changed.

/** Card ids in feed order: live cards by position, then the skipped ones. */
export const selectFeedOrder = (state: AppState): readonly string[] => {
  const skipped = (id: string) => state.cardsById[id]?.status === WORKOUT_EXERCISE_STATUS.Skipped;
  return [...state.cardIds.filter((id) => !skipped(id)), ...state.cardIds.filter(skipped)];
};

/** The active row: the draft's row while it exists, else the first pending row of a live card. */
export const selectActiveRow = (state: AppState): RowRef | null => {
  const { draft } = state;
  if (
    draft !== null &&
    draft.setId in state.setsById &&
    draft.workoutExerciseId in state.cardsById
  ) {
    return { cardId: draft.workoutExerciseId, setId: draft.setId };
  }
  for (const cardId of selectFeedOrder(state)) {
    if (state.cardsById[cardId]?.status === WORKOUT_EXERCISE_STATUS.Skipped) continue;
    const setId = state.setIdsByCard[cardId]?.find(
      (id) => state.setsById[id]?.status === SET_STATUS.Pending,
    );
    if (setId !== undefined) return { cardId, setId };
  }
  return null;
};

export const selectActiveSetId = (state: AppState): string | null =>
  selectActiveRow(state)?.setId ?? null;
export const selectActiveCardId = (state: AppState): string | null =>
  selectActiveRow(state)?.cardId ?? null;

export type CardMeta = {
  readonly exerciseId: string;
  readonly name: LocalizedName | null;
  readonly type: ExerciseType;
  readonly unit: WeightUnit;
  /** The weight step in `unit` (never converted). */
  readonly step: number;
  readonly skipped: boolean;
};

/** What a card shows of its exercise; shallow-equal while nothing it depends on changes. */
export const selectCardMeta =
  (cardId: string) =>
  (state: AppState): CardMeta | null => {
    const card = state.cardsById[cardId];
    if (card === undefined || state.workout === null) return null;
    const info = state.exerciseInfo[card.exerciseId];
    const unit = info?.exercise.displayUnit ?? state.workout.displayUnit;
    return {
      exerciseId: card.exerciseId,
      name: info?.name ?? null,
      type: info?.exercise.type ?? EXERCISE_TYPE.WeightReps,
      unit,
      step:
        info === undefined
          ? 0
          : unit === WEIGHT_UNIT.Kg
            ? info.exercise.stepKg
            : info.exercise.stepLb,
      skipped: card.status === WORKOUT_EXERCISE_STATUS.Skipped,
    };
  };

/** The placeholder of one row (fact before it, last time, plan); shallow-compared values. */
export const selectPlaceholder =
  (cardId: string, setId: string) =>
  (state: AppState): SetValues | null => {
    const set = state.setsById[setId];
    const card = state.cardsById[cardId];
    if (set === undefined || card === undefined) return null;
    const previous = state.exerciseInfo[card.exerciseId]?.previousSets ?? [];
    return placeholderOf(set, setsOf(state, cardId), previous);
  };

/** The folded card's line as primitives: done work sets × last weight, or planned × offer. */
export const selectCardSummary = (cardId: string) => (state: AppState) => {
  const sets = setsOf(state, cardId);
  const card = state.cardsById[cardId];
  const previous =
    card === undefined ? [] : (state.exerciseInfo[card.exerciseId]?.previousSets ?? []);
  const summary = cardSummaryOf(
    sets.map((set) => ({
      set,
      placeholder: placeholderOf(set, sets, previous),
      isWarmup: set.setType === SET_TYPE.Warmup,
    })),
  );
  return {
    count: summary.count,
    done: summary.done,
    weightKg: summary.values?.weightKg ?? null,
    reps: summary.values?.reps ?? null,
    seconds: summary.values?.seconds ?? null,
  };
};

/** Text of a card's note (cardId) or of the workout's own note (null); '' = none. */
export const selectNoteText =
  (cardId: string | null) =>
  (state: AppState): string =>
    Object.values(state.notesById).find((note) => note.workoutExerciseId === cardId)?.text ?? '';
