export type Size = { readonly width: number; readonly height: number };
export type Point = { readonly x: number; readonly y: number };
export type Frame = Point & Size;

/** What a list knows of its elements: the size each has by itself, and the width of the list. */
export type Measured = { readonly sizes: ReadonlyMap<string, Size>; readonly width: number };

type Laid = {
  /** Where each element is; it is as high as its line. */
  readonly frames: ReadonlyMap<string, Frame>;
  /** Of all the lines together. */
  readonly height: number;
};

/** The layout rounds each width to a pixel: a full line may add up to a little more than the list. */
const ROUNDING = 1;
const NO_SIZE: Size = { width: 0, height: 0 };

/**
 * Where the elements stand in an order: side by side while they fit, then on the next line. An element as
 * wide as the list has a line of its own, so a vertical list is the same.
 */
export const framesInLines = (order: readonly string[], { sizes, width }: Measured): Laid => {
  const frames = new Map<string, Frame>();
  let line: Frame[] = [];
  let ids: string[] = [];
  let [x, y] = [0, 0];
  const endLine = () => {
    const height = Math.max(0, ...line.map((frame) => frame.height));
    line.forEach((frame, at) => frames.set(ids[at] ?? '', { ...frame, height }));
    y += height;
    [line, ids, x] = [[], [], 0];
  };
  for (const id of order) {
    const size = sizes.get(id) ?? NO_SIZE;
    if (line.length > 0 && x + size.width > width + ROUNDING) endLine();
    line.push({ x, y, ...size });
    ids.push(id);
    x += size.width;
  }
  endLine();
  return { frames, height: y };
};

type Lifted = {
  readonly id: string;
  /** Where its middle is: where it was lifted from, and as far from there as the finger went. */
  readonly middle: Point;
};

/**
 * The order in which the lifted element has the place nearest to where it is held; the others keep theirs
 * among themselves. A place in the line it is held over comes first, so the room beside a last line that is
 * not full means the end. It depends on the finger only, never on the order before it, so elements of
 * different sizes do not swap back and forth under a finger that rests.
 */
export const orderUnder = (
  order: readonly string[],
  { id, middle }: Lifted,
  measured: Measured,
): readonly string[] => {
  const others = order.filter((other) => other !== id);
  let best = { order, isInLine: false, distance: Number.POSITIVE_INFINITY };
  for (let at = 0; at <= others.length; at += 1) {
    const tried = [...others.slice(0, at), id, ...others.slice(at)];
    const { frames, height } = framesInLines(tried, measured);
    const frame = frames.get(id);
    if (frame === undefined) continue;
    // Held above the first line or below the last one, it is over that line.
    const y = Math.min(Math.max(middle.y, 0), height);
    const isInLine = y >= frame.y && y <= frame.y + frame.height;
    const distance = Math.hypot(
      frame.x + frame.width / 2 - middle.x,
      frame.y + frame.height / 2 - y,
    );
    const isBetter = isInLine === best.isInLine ? distance < best.distance : isInLine;
    if (isBetter) best = { order: tried, isInLine, distance };
  }
  return best.order;
};
