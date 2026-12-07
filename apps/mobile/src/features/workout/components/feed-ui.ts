import type { WorkoutSet } from '@tally/shared/model';

import type { WorkoutActions } from '../actions/workout-actions';
import type { CardView } from '../lib/feed-view';

/** What the cards need from the screen: the gestures and the screen's own UI state. */
export type FeedUi = {
  readonly actions: WorkoutActions;
  readonly expandedCardId: string | null;
  readonly expand: (cardId: string) => void;
  /** Skip with the reason chips under its toast. */
  readonly skip: (cardId: string) => void;
  readonly openCardMenu: (card: CardView) => void;
  readonly openRowMenu: (card: CardView, set: WorkoutSet) => void;
  readonly openNote: (cardId: string | null) => void;
  readonly stepPanelOpen: boolean;
  readonly toggleStepPanel: () => void;
  readonly rpeFor: string | null;
  readonly toggleRpe: (setId: string) => void;
};
