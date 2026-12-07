import type {
  UserExercise,
  Workout,
  WorkoutDraft,
  WorkoutExercise,
  WorkoutSet,
} from '@tally/shared/model';

import type { AppState } from '@/lib/store/app-state';

import {
  type CardMeta,
  selectActiveRow,
  selectCardMeta,
  selectPlaceholder,
} from '../lib/feed-selectors';
import type { SetValues } from '../lib/placeholders';

/** A card as gestures need it: its meta (unit, step, type), its row and its library row. */
export type CardFacts = CardMeta & {
  readonly card: WorkoutExercise;
  readonly exercise: UserExercise | null;
};

/** The active row with everything a gesture on it needs. */
export type ActiveRow = {
  readonly workout: Workout;
  readonly card: WorkoutExercise;
  readonly set: WorkoutSet;
  /** The draft when it belongs to this row. */
  readonly draft: WorkoutDraft | null;
  readonly placeholder: SetValues | null;
  readonly view: CardFacts;
};

/** One card's facts from the store now (gesture time; no list is built). */
export const cardViewNow = (state: AppState, cardId: string): CardFacts | null => {
  const card = state.cardsById[cardId];
  const meta = selectCardMeta(cardId)(state);
  if (card === undefined || meta === null) return null;
  return { ...meta, card, exercise: state.exerciseInfo[card.exerciseId]?.exercise ?? null };
};

/** The active row as the store has it now; null without a workout or a row to work on. */
export const activeRowNow = (state: AppState): ActiveRow | null => {
  const { workout } = state;
  const ref = selectActiveRow(state);
  if (workout === null || ref === null) return null;
  const set = state.setsById[ref.setId];
  const view = cardViewNow(state, ref.cardId);
  if (set === undefined || view === null) return null;
  const draft = state.draft?.setId === set.id ? state.draft : null;
  const placeholder = selectPlaceholder(ref.cardId, ref.setId)(state);
  return { workout, card: view.card, set, draft, placeholder, view };
};
