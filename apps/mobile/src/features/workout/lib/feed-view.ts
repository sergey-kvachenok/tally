import { nameIn } from '@tally/shared/i18n';
import {
  EXERCISE_TYPE,
  type ExerciseType,
  type Locale,
  type Note,
  SET_STATUS,
  SET_TYPE,
  WEIGHT_UNIT,
  WORKOUT_EXERCISE_STATUS,
  type WeightUnit,
  type Workout,
  type WorkoutDraft,
  type WorkoutExercise,
  type WorkoutSet,
} from '@tally/shared/model';

import type { ExerciseInfo, WorkoutProjection } from '@/lib/store/app-state';

import { feedOrder, type SetsByCard } from './feed-order';
import type { RowRef } from './next-active';
import { placeholderOf, type SetValues } from './placeholders';

// What the feed renders, derived from the store: cards in feed order with their exercise, unit,
// step and rows; each row with its state and placeholder. Pure; the hook memoizes it.

export const ROW_STATE = {
  Pending: 'pending',
  Active: 'active',
  Done: 'done',
  NotDone: 'not_done',
} as const;
export type RowState = (typeof ROW_STATE)[keyof typeof ROW_STATE];

export type SetRowView = {
  readonly set: WorkoutSet;
  readonly state: RowState;
  readonly placeholder: SetValues | null;
  readonly isWarmup: boolean;
};

export type CardView = {
  readonly card: WorkoutExercise;
  readonly title: string;
  readonly type: ExerciseType;
  readonly unit: WeightUnit;
  /** The weight step in `unit` (requirements "Шаг веса": never converted). */
  readonly step: number;
  readonly exercise: ExerciseInfo['exercise'] | null;
  readonly rows: readonly SetRowView[];
  readonly skipped: boolean;
  readonly note: Note | null;
};

/** The active row: the draft's row when it still exists, else the first pending row. */
export const activeRowOf = (
  feed: readonly WorkoutExercise[],
  setsByCard: SetsByCard,
  draft: WorkoutDraft | null,
): RowRef | null => {
  if (draft !== null && setsByCard[draft.workoutExerciseId]?.some((s) => s.id === draft.setId)) {
    return { cardId: draft.workoutExerciseId, setId: draft.setId };
  }
  for (const card of feed) {
    const pending = setsByCard[card.id]?.find((set) => set.status === SET_STATUS.Pending);
    if (pending !== undefined && card.status !== WORKOUT_EXERCISE_STATUS.Skipped)
      return { cardId: card.id, setId: pending.id };
  }
  return null;
};

const stateOf = (set: WorkoutSet, active: RowRef | null): RowState => {
  if (active?.setId === set.id) return ROW_STATE.Active;
  if (set.status === SET_STATUS.Done) return ROW_STATE.Done;
  return set.status === SET_STATUS.NotDone ? ROW_STATE.NotDone : ROW_STATE.Pending;
};

const cardViewOf = (
  card: WorkoutExercise,
  source: { projection: FeedSource; active: RowRef | null; locale: Locale; untitled: string },
): CardView => {
  const { projection, active } = source;
  const info = projection.exerciseInfo[card.exerciseId];
  const sets = projection.setsByCard[card.id] ?? [];
  const unit = info?.exercise.displayUnit ?? projection.workout.displayUnit;
  return {
    card,
    title: info?.name ? nameIn(source.locale, info.name) : source.untitled,
    type: info?.exercise.type ?? EXERCISE_TYPE.WeightReps,
    unit,
    step:
      info === undefined
        ? 0
        : unit === WEIGHT_UNIT.Kg
          ? info.exercise.stepKg
          : info.exercise.stepLb,
    exercise: info?.exercise ?? null,
    rows: sets.map((set) => ({
      set,
      state: stateOf(set, active),
      placeholder: placeholderOf(set, sets, info?.previousSets ?? []),
      isWarmup: set.setType === SET_TYPE.Warmup,
    })),
    skipped: card.status === WORKOUT_EXERCISE_STATUS.Skipped,
    note: projection.notes.find((note) => note.workoutExerciseId === card.id) ?? null,
  };
};

export type FeedSource = Pick<
  WorkoutProjection,
  'exercises' | 'setsByCard' | 'draft' | 'notes' | 'exerciseInfo'
> & { readonly workout: Workout };

export type FeedView = {
  readonly cards: readonly CardView[];
  readonly active: RowRef | null;
  /** The workout's own note (no card). */
  readonly workoutNote: Note | null;
};

/** The whole feed in screen order. */
export const buildFeed = (projection: FeedSource, locale: Locale, untitled: string): FeedView => {
  const feed = feedOrder(projection.exercises);
  const active = activeRowOf(feed, projection.setsByCard, projection.draft);
  const source = { projection, active, locale, untitled };
  const workoutNote = projection.notes.find((note) => note.workoutExerciseId === null) ?? null;
  return { cards: feed.map((card) => cardViewOf(card, source)), active, workoutNote };
};
