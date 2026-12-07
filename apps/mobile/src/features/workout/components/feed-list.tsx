import { useEffect } from 'react';
import { type Animated, LayoutAnimation, View } from 'react-native';

import { useReducedMotion } from '@/components/ui';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { appStore } from '@/lib/store/app-store';
import { useAppStoreShallow } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { selectFeedOrder } from '../lib/feed-selectors';
import { FeedItem } from './feed-item';

/**
 * The cards in feed order (live by position, skipped last). It re-renders only when the order
 * changes; a changed order animates into place (not under reduced motion).
 */
export const FeedList = ({ dragY }: { readonly dragY: Animated.Value }) => {
  useRenderProbe('FeedList');
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const ids = useAppStoreShallow(selectFeedOrder);
  // Configured from the store listener, before React lays out the new order.
  useEffect(
    () =>
      appStore.subscribe((state, previous) => {
        if (state.cardIds !== previous.cardIds && !reduced) {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        }
      }),
    [reduced],
  );
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {ids.map((cardId) => (
        <FeedItem key={cardId} cardId={cardId} dragY={dragY} />
      ))}
    </View>
  );
};
