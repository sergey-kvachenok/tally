import { type ComponentRef, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, useWindowDimensions, type View } from 'react-native';

/** The next smaller size to try, in tenths; null when it fits, or when there is no place yet. */
const smallerSize = (size: number, needed: number, place: number): number | null => {
  if (place <= 0 || needed <= place) return null;
  const next = Math.floor(((size * place) / needed) * 10) / 10;
  return next > 0 ? next : null;
};

/**
 * The size a text of one line is drawn at: `full`, or just small enough to be seen whole in its place.
 * `line` is the view that is as wide as the text at that size. It is measured before anything is
 * drawn, so no cut text is seen; and again at each smaller size, since a large system font does not
 * grow all sizes alike and Android rounds them up to whole pixels. `onLineLayout` measures once more when the
 * text comes out wider by itself (its font was not there yet). `of` says what was measured.
 */
export const useFittedSize = (text: string, full: number) => {
  const { fontScale } = useWindowDimensions();
  const place = useRef<ComponentRef<typeof View>>(null);
  const line = useRef<ComponentRef<typeof View>>(null);
  const [placeWidth, setPlaceWidth] = useState(0);
  const key = [text, full, fontScale, placeWidth].join('|');
  const [fitted, setFitted] = useState({ key, size: full });
  const size = fitted.key === key ? fitted.size : full;
  const fit = useCallback(() => {
    if (place.current === null || line.current === null) return;
    const next = smallerSize(
      size,
      line.current.getBoundingClientRect().width,
      place.current.getBoundingClientRect().width,
    );
    if (next !== null) setFitted({ key, size: next });
  }, [key, size]);
  useLayoutEffect(fit, [fit]);
  const onLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    setPlaceWidth(nativeEvent.layout.width);
  }, []);
  return { size, place, line, onLayout, onLineLayout: fit, of: `${key}|${String(size)}` };
};
