import { useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useOnLeave } from '@/lib/navigation/use-on-leave';
import { EDGE_SCROLL } from '@/lib/theme/tokens';

import { DragScrollerContext } from './drag-scroller';
import { createEdgeScrolling } from './edge-scrolling';
import {
  type Frame,
  framesInLines,
  type Measured,
  orderUnder,
  type Point,
} from './frames-in-lines';
import type { LiftedTile, SortableTouch } from './sortable-cell';

type Held = {
  readonly id: string;
  /** The order it was lifted in. Another one by now: the list changed under the finger, and the drag is over. */
  readonly from: readonly string[];
  /** The order if the finger went up now. */
  readonly order: readonly string[];
  /** The highest the list was since: were it lower, what scrolls it could move it under the finger. */
  readonly height: number;
};

/** A drag as the touches and the frames know it. */
type Drag = Held & {
  /** Where the element was lifted from. */
  readonly frame: Frame;
  readonly tile: LiftedTile;
  readonly start: { readonly finger: Point; readonly offset: number };
  readonly finger: Point;
  /** Further than a mere touch: only then the list may scroll by itself. */
  readonly hasMoved: boolean;
};

/** How far the element is from where it was lifted: as far as the finger went, and the list under it. */
const travelOf = ({ start, finger }: Drag, offset: number): Point => ({
  x: finger.x - start.finger.x,
  y: finger.y - start.finger.y + offset - start.offset,
});

const isSameOrder = (a: readonly string[], b: readonly string[]): boolean =>
  a.every((id, at) => id === b[at]);

/**
 * A drag in a list: which element is lifted, and where every one is meanwhile. The state changes when the
 * order does, not when the finger moves or the list scrolls. `onReorder` is called once, when the finger
 * goes up over another order; after it the list shows `ids` again, which are the new order only when it
 * was taken.
 */
export const useSorting = (
  ids: readonly string[],
  measured: Measured,
  onReorder: (ids: readonly string[]) => void,
) => {
  const [held, setHeld] = useState<Held | null>(null);
  const lifted = held?.from === ids ? held : null;
  const order = lifted?.order ?? ids;
  const laid = useMemo(() => framesInLines(order, measured), [order, measured]);
  const height = Math.max(laid.height, lifted?.height ?? 0);

  const latest = useRef({ ids, measured, onReorder, laid });
  useEffect(() => {
    latest.current = { ids, measured, onReorder, laid };
  });
  // The same drag for the touches and the frames, which may come faster than it is drawn.
  const drag = useRef<Drag | null>(null);
  const scroller = useContext(DragScrollerContext);

  const [touch] = useState((): SortableTouch => {
    /** Puts the element under the finger and the others in the order that means; false: the drag is over. */
    const settle = (): boolean => {
      const now = drag.current;
      if (now?.from !== latest.current.ids) return false;
      const { id, from, frame } = now;
      const travel = travelOf(now, scroller.offset());
      const place = { x: frame.x + travel.x, y: frame.y + travel.y };
      now.tile.show(place);
      const middle = { x: place.x + frame.width / 2, y: place.y + frame.height / 2 };
      const next = orderUnder(from, { id, middle }, latest.current.measured);
      if (!isSameOrder(next, now.order)) {
        const tall = framesInLines(next, latest.current.measured).height;
        const height = Math.max(now.height, tall);
        drag.current = { ...now, order: next, height };
        setHeld({ id, from, order: next, height });
      }
      return true;
    };
    const edge = createEdgeScrolling(scroller);
    const follow = (finger: Point) => {
      if (drag.current === null) return;
      drag.current = { ...drag.current, finger };
      settle();
    };
    const end = () => {
      edge.stop();
      scroller.letGo();
      drag.current?.tile.land();
      drag.current = null;
      setHeld(null);
    };
    return {
      lift: (id, finger, tile) => {
        // A second finger, on another element.
        if (drag.current !== null) {
          end();
          return;
        }
        const { ids: from, laid } = latest.current;
        const frame = laid.frames.get(id);
        if (frame === undefined) return;
        const start = { finger, offset: scroller.offset() };
        const lifted: Held = { id, from, order: from, height: laid.height };
        drag.current = { ...lifted, frame, tile, start, finger, hasMoved: false };
        scroller.hold();
        setHeld(lifted);
      },
      follow: (finger) => {
        follow(finger);
        const now = drag.current;
        if (now === null) return;
        const { x, y } = now.start.finger;
        const hasMoved =
          now.hasMoved || Math.hypot(finger.x - x, finger.y - y) >= EDGE_SCROLL.after;
        drag.current = { ...now, hasMoved };
        if (hasMoved) edge.follow(finger.y, settle);
      },
      release: (finger) => {
        follow(finger);
        const done = drag.current;
        end();
        if (done?.from !== latest.current.ids) return;
        if (!isSameOrder(done.order, done.from)) latest.current.onReorder(done.order);
      },
      cancel: end,
    };
  });
  // The list is another one now, under the finger: the drag was of the one before.
  useEffect(() => {
    if (drag.current !== null && drag.current.from !== ids) touch.cancel();
  }, [ids, touch]);
  // The app leaves the foreground, or the screen its place in front.
  useOnLeave(touch.cancel);
  return { frames: laid.frames, height, liftedId: lifted?.id ?? null, touch };
};
