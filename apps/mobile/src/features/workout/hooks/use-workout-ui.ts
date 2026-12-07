import type { WorkoutSet } from '@tally/shared/model';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { setToastAccessory, TOAST_ACCESSORY, toastStore } from '@/lib/store/toast-store';

import type { WorkoutActions } from '../actions/workout-actions';
import type { FeedUi } from '../components/feed-ui';
import { CARD_FOLD_DELAY_MS } from '../constants';
import type { CardView, FeedView } from '../lib/feed-view';

/** The one sheet that can be open over the feed. */
export type WorkoutSheet =
  | { readonly kind: 'search'; readonly replace: CardView | null }
  | { readonly kind: 'card'; readonly card: CardView }
  | { readonly kind: 'row'; readonly card: CardView; readonly set: WorkoutSet }
  | { readonly kind: 'note'; readonly cardId: string | null }
  | { readonly kind: 'workout' };

/** A state to open the screen in (screen previews): a sheet, the step panel, an RPE row. */
export type WorkoutUiInitial = {
  readonly sheet?: 'search' | 'workout' | 'card';
  readonly query?: string;
  readonly stepPanelOpen?: boolean;
  /** The RPE row of this set number in the first card. */
  readonly rpeSetNo?: number;
};

const initialSheet = (feed: FeedView | null, initial: WorkoutUiInitial): WorkoutSheet | null => {
  const card = feed?.cards.find((c) => !c.skipped);
  if (initial.sheet === 'search') return { kind: 'search', replace: null };
  if (initial.sheet === 'workout') return { kind: 'workout' };
  return initial.sheet === 'card' && card !== undefined ? { kind: 'card', card } : null;
};

const initialRpe = (feed: FeedView | null, setNo: number | undefined): string | null =>
  feed?.cards[0]?.rows.find((row) => row.set.setNo === setNo)?.set.id ?? null;

/**
 * The screen's own state (never commands): the open card, the open sheet, the step panel and
 * the RPE row. The open card follows the active row a second after "✓" moved it to another.
 */
export const useWorkoutUi = (
  feed: FeedView | null,
  actions: WorkoutActions,
  initial: WorkoutUiInitial = {},
) => {
  const activeCardId = feed?.active?.cardId ?? null;
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sheet, setSheet] = useState<WorkoutSheet | null>(() => initialSheet(feed, initial));
  const [stepPanelOpen, setStepPanel] = useState(initial.stepPanelOpen ?? false);
  const [rpeFor, setRpeFor] = useState<string | null>(() => initialRpe(feed, initial.rpeSetNo));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setExpanded(activeCardId);
    }, CARD_FOLD_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [activeCardId]);
  const skip = useCallback(
    (cardId: string) => {
      const result = actions.skip(cardId);
      if (result.ok) {
        const accessory = {
          kind: TOAST_ACCESSORY.SkipReason,
          workoutExerciseId: cardId,
          reason: null,
        };
        setToastAccessory(toastStore, result.command.commandId, accessory);
      }
    },
    [actions],
  );
  const ui: FeedUi = useMemo(
    () => ({
      actions,
      expandedCardId:
        expanded ?? activeCardId ?? feed?.cards.find((c) => !c.skipped)?.card.id ?? null,
      expand: setExpanded,
      skip,
      openCardMenu: (card) => {
        setSheet({ kind: 'card', card });
      },
      openRowMenu: (card, set) => {
        setSheet({ kind: 'row', card, set });
      },
      openNote: (cardId) => {
        setSheet({ kind: 'note', cardId });
      },
      stepPanelOpen,
      toggleStepPanel: () => {
        setStepPanel((open) => !open);
      },
      rpeFor,
      toggleRpe: (setId) => {
        setRpeFor((current) => (current === setId ? null : setId));
      },
    }),
    [actions, expanded, activeCardId, feed, skip, stepPanelOpen, rpeFor],
  );
  return {
    ui,
    sheet,
    setSheet,
    closeSheet: () => {
      setSheet(null);
    },
  };
};
