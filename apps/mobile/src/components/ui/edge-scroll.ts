import { EDGE_SCROLL } from '@/lib/theme/tokens';

/** What is seen of a list, in the coordinates of the finger. */
export type Edges = { readonly top: number; readonly bottom: number };

type Scrolled = {
  readonly offset: number;
  /** How far the list scrolls at most; 0 when all of it is seen. */
  readonly end: number;
};

/**
 * Where the list is scrolled to after `elapsedMs` with the finger at the height `finger`: on towards the
 * edge it is near, faster the nearer it is, and never past the ends of the list.
 */
export const offsetUnder = (
  finger: number,
  { top, bottom }: Edges,
  { offset, end }: Scrolled,
  elapsedMs: number,
): number => {
  // In a low list the zones of both edges do not overlap.
  const zone = Math.min(EDGE_SCROLL.zone, (bottom - top) / 2);
  if (zone <= 0) return offset;
  const inside = Math.min(Math.max(finger, top), bottom);
  const up = Math.max(0, 1 - (inside - top) / zone);
  const down = Math.max(0, 1 - (bottom - inside) / zone);
  const seconds = Math.min(elapsedMs, EDGE_SCROLL.longestFrameMs) / 1000;
  const next = offset + (down - up) * EDGE_SCROLL.perSecond * seconds;
  return Math.min(Math.max(next, 0), end);
};
