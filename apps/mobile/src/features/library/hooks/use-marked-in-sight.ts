import { useCallback, useEffect, useRef, useState } from 'react';
import type { SectionList } from 'react-native';

import type { ShownView } from '@/components/ui';
import { useToastTop } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { offsetIntoSight, type Span } from '../lib/into-sight';

/**
 * Brings a marked row of a list into sight (requirements 4.6) once it has its place, and again when
 * the toast over the list gets its own: either may come first. A row far down is not mounted by a
 * virtualised list, so a list with a marked one mounts all its `cells`; and it ends with room for
 * the toast, which stays, so the list does not jump when the toast goes.
 */
export const useMarkedInSight = <Item, Section>(isMarked: boolean, cells: number) => {
  const { aboveTabBar } = useTheme().theme.layout.toast;
  const toastTop = useToastTop();
  const frame = useRef<ShownView>(null);
  const list = useRef<SectionList<Item, Section>>(null);
  const mark = useRef<ShownView>(null);
  const [room, setRoom] = useState(0);

  const bringIntoSight = useCallback(() => {
    const scroll = list.current?.getScrollResponder();
    const content = scroll?.getInnerViewRef();
    if (!isMarked || !scroll || !content || !mark.current) return;
    let seen: Span | null = null;
    let contentY = 0;
    // Asked together and answered in this order: no scroll comes between, so how far the list is
    // scrolled is never older than where the row is.
    frame.current?.measureInWindow((_x, y, _width, height) => {
      seen = { y, height };
    });
    content.measureInWindow((_x, y) => {
      contentY = y;
    });
    mark.current.measureInWindow((_x, y, _width, height) => {
      // A screen behind another one has no size yet; its layout comes again when it is shown.
      if (seen === null || height === 0) return;
      // As much space over the toast as there is under it.
      const covered =
        toastTop === null ? 0 : Math.max(0, seen.y + seen.height - toastTop + aboveTabBar);
      setRoom((known) => Math.max(known, covered));
      const offset = seen.y - contentY;
      const to = offsetIntoSight({ row: { y, height }, list: seen, offset, covered });
      if (to !== null) scroll.scrollTo({ y: to, animated: false });
    });
  }, [isMarked, toastTop, aboveTabBar]);
  // Again once the list has the room: before it, the last row could not come above the toast.
  useEffect(bringIntoSight, [bringIntoSight, room]);

  // The rows get this one, so it stays the same when the toast comes.
  const latest = useRef(bringIntoSight);
  useEffect(() => {
    latest.current = bringIntoSight;
  }, [bringIntoSight]);
  const onMarkShown = useCallback((shown: ShownView) => {
    mark.current = shown;
    latest.current();
  }, []);
  return {
    frame,
    list,
    onMarkShown,
    room,
    listProps: {
      onContentSizeChange: bringIntoSight,
      ...(isMarked
        ? { initialNumToRender: cells, maxToRenderPerBatch: cells, windowSize: cells }
        : {}),
    },
  };
};
