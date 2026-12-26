import { type ComponentRef, type RefObject, useLayoutEffect, useState } from 'react';
import type { View } from 'react-native';

type Measured = RefObject<ComponentRef<typeof View> | null>;

/**
 * The room before a text that puts it in the middle of its place. `lineRef` is as wide as the text; `of` says
 * what is measured and changes with it. It is measured before anything is drawn.
 */
export const useIndent = (of: string, lineRef: Measured, placeRef: Measured): number => {
  const [indent, setIndent] = useState(0);
  useLayoutEffect(() => {
    if (placeRef.current === null || lineRef.current === null) return;
    const room =
      placeRef.current.getBoundingClientRect().width -
      lineRef.current.getBoundingClientRect().width;
    const next = Math.max(0, room / 2);
    if (next !== indent) setIndent(next);
  }, [of, indent, lineRef, placeRef]);
  return indent;
};
