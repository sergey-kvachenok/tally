import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import { SCROLL_EVENT_MS } from '@/lib/theme/tokens';

import { type DragScroller, DragScrollerContext } from './drag-scroller';
import { type Edges, offsetUnder } from './edge-scroll';

type Props = {
  readonly children: ReactNode;
  readonly contentContainerStyle: ViewStyle;
  readonly testID?: string;
};

/**
 * What scrolls around a SortableList: by a finger beside the elements, and by itself while an element is
 * held near the top or the bottom edge.
 */
export const DragScroll = ({ children, contentContainerStyle, testID }: Props) => {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const seen = useRef({ offset: 0, height: 0, contentHeight: 0 });
  /** While an element is held: where the edges are, null until they are measured. */
  const held = useRef<{ edges: Edges | null } | null>(null);
  const end = () => Math.max(0, seen.current.contentHeight - seen.current.height);

  const [scroller] = useState((): DragScroller => ({
    offset: () => seen.current.offset,
    hold: () => {
      const drag: { edges: Edges | null } = { edges: null };
      held.current = drag;
      // In the window, as the place of the finger is.
      frame.current?.measureInWindow((_x, top) => {
        drag.edges = { top, bottom: top + seen.current.height };
      });
    },
    letGo: () => {
      held.current = null;
    },
    scrollUnder: (finger, elapsedMs) => {
      if (held.current === null) return false;
      const { edges } = held.current;
      if (edges === null) return true;
      const { offset } = seen.current;
      const next = offsetUnder(finger, edges, { offset, end: end() }, elapsedMs);
      if (next === offset) return false;
      seen.current.offset = next;
      scroll.current?.scrollTo({ y: next, animated: false });
      return true;
    },
  }));

  // During a drag these say where the list was some frames ago: the drag knows where it is.
  const follow = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (held.current === null) seen.current.offset = nativeEvent.contentOffset.y;
  };
  return (
    <View ref={frame} style={styles.frame}>
      <ScrollView
        ref={scroll}
        testID={testID}
        contentContainerStyle={contentContainerStyle}
        scrollEventThrottle={SCROLL_EVENT_MS}
        onScroll={follow}
        onScrollEndDrag={follow}
        onMomentumScrollEnd={follow}
        onLayout={({ nativeEvent }) => {
          seen.current.height = nativeEvent.layout.height;
        }}
        onContentSizeChange={(_width, height) => {
          seen.current.contentHeight = height;
          // A list that got lower is moved back to its new end.
          seen.current.offset = Math.min(seen.current.offset, end());
        }}
      >
        <DragScrollerContext value={scroller}>{children}</DragScrollerContext>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({ frame: { flex: 1 } });
