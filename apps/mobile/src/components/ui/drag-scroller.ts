import { createContext } from 'react';

/** What a drag asks of the list that scrolls around the dragged elements. */
export type DragScroller = {
  /** How far the list is scrolled. */
  readonly offset: () => number;
  /** A drag begins: until it ends the drag alone scrolls. */
  readonly hold: () => void;
  readonly letGo: () => void;
  /** Scrolls for a finger that was at the height `finger` for `elapsedMs`; false: there is nowhere to go. */
  readonly scrollUnder: (finger: number, elapsedMs: number) => boolean;
};

/** Of the DragScroll around a SortableList; without one a drag scrolls nothing. */
export const DragScrollerContext = createContext<DragScroller>({
  offset: () => 0,
  hold: () => undefined,
  letGo: () => undefined,
  scrollUnder: () => false,
});
