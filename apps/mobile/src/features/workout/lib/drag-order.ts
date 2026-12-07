// Dropping a dragged card (requirements: drag by the ⋮⋮ handle): the card moves past a
// neighbour once it has travelled over half of that neighbour's height.

/** The index the card at `from` lands on after travelling `dy` (heights in feed order). */
export const dropIndex = (heights: readonly number[], from: number, dy: number): number => {
  let index = from;
  let left = dy;
  const direction = dy > 0 ? 1 : -1;
  for (;;) {
    const next = heights[index + direction];
    if (next === undefined || direction * left < next / 2) return index;
    left -= direction * next;
    index += direction;
  }
};

/** `ids` with the one at `from` moved to `to`. */
export const moveId = (ids: readonly string[], from: number, to: number): readonly string[] => {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return ids;
  next.splice(to, 0, moved);
  return next;
};
