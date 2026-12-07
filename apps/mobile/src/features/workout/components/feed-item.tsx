import { WORKOUT_EXERCISE_STATUS } from '@tally/shared/model';
import { memo, useCallback } from 'react';
import { Animated, type LayoutChangeEvent } from 'react-native';

import { useAppStore } from '@/lib/store/use-app-store';

import { useWorkoutContext, useWorkoutUi } from '../hooks/workout-ui-store';
import { CollapsedCard } from './collapsed-card';
import { ExpandedCard } from './expanded-card';
import { SkippedCard } from './skipped-card';

type Props = { readonly cardId: string; readonly dragY: Animated.Value };

/** One card of the feed: open, folded or skipped; follows the finger while dragged. */
export const FeedItem = memo(function FeedItem({ cardId, dragY }: Props) {
  const { onCardLayout } = useWorkoutContext();
  const expanded = useWorkoutUi((s) => s.expandedCardId === cardId);
  const dragging = useWorkoutUi((s) => s.dragging === cardId);
  const skipped = useAppStore(
    (s) => s.cardsById[cardId]?.status === WORKOUT_EXERCISE_STATUS.Skipped,
  );
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      onCardLayout(cardId, { y, height });
    },
    [onCardLayout, cardId],
  );
  const body = skipped ? (
    <SkippedCard cardId={cardId} />
  ) : expanded ? (
    <ExpandedCard cardId={cardId} />
  ) : (
    <CollapsedCard cardId={cardId} />
  );
  return (
    <Animated.View
      onLayout={onLayout}
      style={dragging ? { transform: [{ translateY: dragY }], zIndex: 1 } : undefined}
    >
      {body}
    </Animated.View>
  );
});
