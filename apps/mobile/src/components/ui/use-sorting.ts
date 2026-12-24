import { useEffect, useMemo, useRef, useState } from 'react';

import { useOnLeave } from '@/lib/navigation/use-on-leave';

import { type Frame, framesInLines, type Measured, orderUnder } from './frames-in-lines';
import type { SortableTouch } from './sortable-cell';

type Held = {
  readonly id: string;
  /** The order it was lifted in. Another one by now: the list changed under the finger, and the drag is over. */
  readonly from: readonly string[];
  /** The order if the finger went up now. */
  readonly order: readonly string[];
};

const isSameOrder = (a: readonly string[], b: readonly string[]): boolean =>
  a.every((id, at) => id === b[at]);

/**
 * A drag in a list: which element is lifted, and where every one is meanwhile. The state changes when the
 * order does, not when the finger moves. `onReorder` is called once, when the finger goes up over another
 * order; after it the list shows `ids` again, which are the new order only when it was taken.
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

  const latest = useRef({ ids, measured, onReorder, frames: laid.frames });
  useEffect(() => {
    latest.current = { ids, measured, onReorder, frames: laid.frames };
  });
  // The same drag for the touches, which may come faster than it is drawn.
  const drag = useRef<(Held & { readonly frame: Frame }) | null>(null);

  const [touch] = useState((): SortableTouch => {
    const end = () => {
      drag.current = null;
      setHeld(null);
    };
    return {
      lift: (id) => {
        const { ids: from, frames } = latest.current;
        const frame = frames.get(id);
        if (frame === undefined) return;
        drag.current = { id, from, order: from, frame };
        setHeld({ id, from, order: from });
      },
      follow: (travel) => {
        const now = drag.current;
        if (now?.from !== latest.current.ids) return false;
        const { id, from, frame } = now;
        const middle = {
          x: frame.x + frame.width / 2 + travel.x,
          y: frame.y + frame.height / 2 + travel.y,
        };
        const next = orderUnder(from, { id, middle }, latest.current.measured);
        if (!isSameOrder(next, now.order)) {
          drag.current = { ...now, order: next };
          setHeld({ id, from, order: next });
        }
        return true;
      },
      release: () => {
        const done = drag.current;
        end();
        if (done?.from !== latest.current.ids) return;
        if (!isSameOrder(done.order, done.from)) latest.current.onReorder(done.order);
      },
      cancel: end,
    };
  });
  // The app leaves the foreground, or the screen its place in front.
  useOnLeave(touch.cancel);
  return { ...laid, liftedId: lifted?.id ?? null, touch };
};
