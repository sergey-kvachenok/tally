import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, type GestureResponderEvent, View, type ViewStyle } from 'react-native';

import { MOVE_MS } from '@/lib/theme/tokens';

/** How far the finger went since it lifted an element. */
export type Travel = { readonly x: number; readonly y: number };

/** What a list does with a touch of an element; the same functions while the list is there. */
export type SortableTouch = {
  readonly lift: (id: string) => void;
  /** False: the element is not lifted any more, and the finger moves nothing. */
  readonly follow: (travel: Travel) => boolean;
  readonly release: () => void;
  readonly cancel: () => void;
};

type Props = {
  readonly id: string;
  readonly style: ViewStyle;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isLifted: boolean;
  readonly isMotionReduced: boolean;
  readonly touch: SortableTouch;
  readonly renderItem: (id: string, isLifted: boolean) => ReactNode;
};

type Start = Travel & { readonly pageX: number; readonly pageY: number };
const isOneFinger = ({ nativeEvent }: GestureResponderEvent): boolean =>
  nativeEvent.touches.length === 1;

/**
 * An element of a SortableList at its place. A finger lifts it at once and it follows the finger; one that
 * is not lifted goes to its place. Only its animated value moves: nothing is rendered per move.
 */
export const SortableCell = memo(function SortableCell({
  id,
  style,
  x,
  y,
  width,
  height,
  isLifted,
  isMotionReduced,
  touch,
  renderItem,
}: Props) {
  const [place] = useState(() => new Animated.ValueXY({ x, y }));
  const start = useRef<Start>({ x, y, pageX: 0, pageY: 0 });
  useEffect(() => {
    if (isLifted) return undefined;
    const duration = isMotionReduced ? 0 : MOVE_MS;
    const move = Animated.timing(place, { toValue: { x, y }, duration, useNativeDriver: true });
    move.start();
    return () => {
      move.stop();
    };
  }, [place, x, y, isLifted, isMotionReduced]);
  const follow = ({ nativeEvent }: GestureResponderEvent) => {
    const from = start.current;
    const travel = { x: nativeEvent.pageX - from.pageX, y: nativeEvent.pageY - from.pageY };
    if (touch.follow(travel)) place.setValue({ x: from.x + travel.x, y: from.y + travel.y });
  };
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        style,
        AT_START,
        { width, height, zIndex: isLifted ? 1 : 0, transform: place.getTranslateTransform() },
      ]}
    >
      {/* The element only: the gap around it is left to the list, which scrolls by it. */}
      <View
        onStartShouldSetResponder={isOneFinger}
        onResponderGrant={({ nativeEvent }) => {
          start.current = { x, y, pageX: nativeEvent.pageX, pageY: nativeEvent.pageY };
          touch.lift(id);
          // The list around it does not scroll under the finger.
          return true;
        }}
        onResponderStart={(event) => {
          if (!isOneFinger(event)) touch.cancel();
        }}
        onResponderMove={follow}
        onResponderRelease={touch.release}
        onResponderTerminate={touch.cancel}
        onResponderTerminationRequest={never}
        style={FILL}
      >
        {renderItem(id, isLifted)}
      </View>
    </Animated.View>
  );
});

const never = (): boolean => false;
const FILL: ViewStyle = { flexGrow: 1 };
const AT_START: ViewStyle = { position: 'absolute', top: 0, left: 0 };
