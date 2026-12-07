import { WORKOUT_EXERCISE_STATUS } from '@tally/shared/model';
import { useMemo, useState } from 'react';
import { Animated } from 'react-native';

import { appStore } from '@/lib/store/app-store';

import type { WorkoutActions } from '../actions/workout-actions';
import { dropIndex, moveId } from '../lib/drag-order';
import { selectFeedOrder } from '../lib/feed-selectors';
import {
  type CardLayout,
  type DragController,
  setUi,
  type WorkoutUiStore,
} from './workout-ui-store';

/** Reorders a dragged card on drop; a move only updates an Animated value (no render). */
export const useDragController = (
  actions: WorkoutActions,
  ui: WorkoutUiStore,
  layouts: Map<string, CardLayout>,
): { readonly drag: DragController; readonly dragY: Animated.Value } => {
  const [dragY] = useState(() => new Animated.Value(0));
  const drag = useMemo<DragController>(() => {
    const reorder = (cardId: string, to: (from: number, live: readonly string[]) => number) => {
      const state = appStore.getState();
      const all = selectFeedOrder(state);
      const live = all.filter(
        (id) => state.cardsById[id]?.status !== WORKOUT_EXERCISE_STATUS.Skipped,
      );
      const from = live.indexOf(cardId);
      const target = Math.min(Math.max(to(from, live), 0), live.length - 1);
      if (from < 0 || target === from) return;
      actions.reorder([...moveId(live, from, target), ...all.filter((id) => !live.includes(id))]);
    };
    return {
      start: (cardId) => {
        dragY.setValue(0);
        setUi(ui, { dragging: cardId });
      },
      move: (dy) => {
        dragY.setValue(dy);
      },
      drop: (cardId, dy) => {
        setUi(ui, { dragging: null });
        dragY.setValue(0);
        reorder(cardId, (from, live) =>
          dropIndex(
            live.map((id) => layouts.get(id)?.height ?? 0),
            from,
            dy,
          ),
        );
      },
      step: (cardId, direction) => {
        reorder(cardId, (from) => from + direction);
      },
    };
  }, [actions, ui, layouts, dragY]);
  return { drag, dragY };
};
