import {
  DEFAULT_LOCALE,
  type Workout,
  type WorkoutDraft,
  type WorkoutExercise,
  type WorkoutSet,
} from '@tally/shared/model';

import type { AppState } from '@/lib/store/app-state';

import { buildFeed, type CardView } from '../lib/feed-view';
import type { SetValues } from '../lib/placeholders';

/** The active row with everything a gesture on it needs. */
export type ActiveRow = {
  readonly workout: Workout;
  readonly card: WorkoutExercise;
  readonly set: WorkoutSet;
  /** The draft when it belongs to this row. */
  readonly draft: WorkoutDraft | null;
  readonly placeholder: SetValues | null;
  readonly view: CardView;
};

/** The active row as the store has it now; null without a workout or a row to work on. */
export const activeRowNow = (state: AppState): ActiveRow | null => {
  const { workout } = state;
  if (workout === null) return null;
  const feed = buildFeed({ ...state, workout }, DEFAULT_LOCALE, '');
  const view = feed.cards.find((card) => card.card.id === feed.active?.cardId);
  const row = view?.rows.find((r) => r.set.id === feed.active?.setId);
  if (view === undefined || row === undefined) return null;
  const draft = state.draft?.setId === row.set.id ? state.draft : null;
  return { workout, card: view.card, set: row.set, draft, placeholder: row.placeholder, view };
};
