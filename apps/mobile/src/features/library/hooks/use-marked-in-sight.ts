import { useCallback, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type SectionList,
  useWindowDimensions,
} from 'react-native';

import type { ShownView } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

import { offsetIntoSight } from '../lib/into-sight';

/**
 * Brings a marked row of a list into sight once, when it is shown (requirements 4.6). A row far down
 * is not mounted by a virtualised list, so a list with a marked one mounts all its `cells`; and it
 * ends with room for the toast, which stays, so the list does not jump when the mark goes.
 */
export const useMarkedInSight = <Item, Section>(isMarked: boolean, cells: number) => {
  const { layout } = useTheme().theme;
  const { fontScale } = useWindowDimensions();
  const frame = useRef<ShownView>(null);
  const list = useRef<SectionList<Item, Section>>(null);
  const offset = useRef(0);
  const [hasRoom, setHasRoom] = useState(isMarked);
  if (isMarked && !hasRoom) setHasRoom(true);
  const { minHeight, aboveTabBar } = layout.toast;
  // The toast with its space under it, and as much over it.
  const covered = minHeight * Math.max(fontScale, 1) + 2 * aboveTabBar;

  const onScroll = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = nativeEvent.contentOffset.y;
  }, []);
  const onMarkShown = useCallback(
    (mark: ShownView) => {
      frame.current?.measureInWindow((_listX, listY, _listWidth, listHeight) => {
        mark.measureInWindow((_x, y, _width, height) => {
          // A screen behind another one has no size yet; its layout comes again when it is shown.
          if (height === 0) return;
          const to = offsetIntoSight({
            row: { y, height },
            list: { y: listY, height: listHeight },
            offset: offset.current,
            covered,
          });
          if (to !== null) list.current?.getScrollResponder()?.scrollTo({ y: to, animated: false });
        });
      });
    },
    [covered],
  );
  return {
    frame,
    list,
    onMarkShown,
    room: hasRoom ? covered : 0,
    listProps: {
      onScroll,
      ...(isMarked
        ? { initialNumToRender: cells, maxToRenderPerBatch: cells, windowSize: cells }
        : {}),
    },
  };
};
