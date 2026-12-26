import { type ComponentRef, type RefObject, useCallback, useLayoutEffect, useState } from 'react';
import type { View } from 'react-native';

type Element = ComponentRef<typeof View>;
type Measured = RefObject<Element | null>;

const roomBefore = (line: Element, place: Element): number =>
  Math.max(0, (place.getBoundingClientRect().width - line.getBoundingClientRect().width) / 2);

/**
 * The room before a text that puts it in the middle of its place. `lineRef` is as wide as the text; `of` says
 * what is measured and changes with it. It is measured before anything is drawn, and once more by
 * `onIndentLayout` when the text comes out of another width (its font was not there yet).
 */
export const useIndent = (of: string, lineRef: Measured, placeRef: Measured) => {
  const [indent, setIndent] = useState(0);
  useLayoutEffect(() => {
    if (lineRef.current === null || placeRef.current === null) return;
    const next = roomBefore(lineRef.current, placeRef.current);
    if (next !== indent) setIndent(next);
  }, [of, indent, lineRef, placeRef]);
  const onIndentLayout = useCallback(() => {
    if (lineRef.current === null || placeRef.current === null) return;
    setIndent(roomBefore(lineRef.current, placeRef.current));
  }, [lineRef, placeRef]);
  return { indent, onIndentLayout };
};
