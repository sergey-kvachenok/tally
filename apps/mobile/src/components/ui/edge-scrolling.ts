import type { DragScroller } from './drag-scroller';

/**
 * The frames in which a list scrolls by itself. They run only while the finger is near an edge and the list
 * can go on.
 */
export const createEdgeScrolling = (scroller: DragScroller) => {
  let finger = 0;
  let tell = (): boolean => false;
  let frame: number | null = null;
  const stop = (): void => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };
  const next = (before: number | null): void => {
    frame = requestAnimationFrame((now) => {
      frame = null;
      const goesOn = before === null || (scroller.scrollUnder(finger, now - before) && tell());
      if (goesOn) next(now);
    });
  };
  return {
    /** The finger is at this height now; `onScrolled`, after each frame, says whether the drag still is. */
    follow: (y: number, onScrolled: () => boolean): void => {
      finger = y;
      tell = onScrolled;
      if (frame === null) next(null);
    },
    stop,
  };
};
