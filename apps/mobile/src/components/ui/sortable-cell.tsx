import { memo, type ReactNode, useEffect, useMemo, useReducer, useState } from 'react';
import { Animated, View, type ViewStyle } from 'react-native';
import {
  GestureDetector,
  type PanGestureConfig,
  type PanGestureEvent,
  usePanGesture,
} from 'react-native-gesture-handler';

import { MOVE_MS } from '@/lib/theme/tokens';

import type { Point } from './frames-in-lines';

/** The element under the finger, as the drag reaches it past the rendering. */
export type LiftedTile = {
  /** Draws it at a place of the list. */
  readonly show: (place: Point) => void;
  /** The drag is over: it goes to the place it is rendered at. */
  readonly land: () => void;
};

/** What a list does with a touch of an element; the same functions while the list is there. */
export type SortableTouch = {
  readonly lift: (id: string, finger: Point, tile: LiftedTile) => void;
  readonly follow: (finger: Point) => void;
  /** The finger went up here, which may be further than its last move said. */
  readonly release: (finger: Point) => void;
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

const fingerOf = ({
  absoluteX,
  absoluteY,
}: Pick<PanGestureEvent, 'absoluteX' | 'absoluteY'>): Point => ({
  x: absoluteX,
  y: absoluteY,
});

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
  // A drag that begins and ends before React renders changes nothing else here, and it has moved the element.
  const [landings, land] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (isLifted) return undefined;
    const duration = isMotionReduced ? 0 : MOVE_MS;
    const move = Animated.timing(place, { toValue: { x, y }, duration, useNativeDriver: true });
    move.start();
    return () => {
      move.stop();
    };
  }, [place, x, y, isLifted, isMotionReduced, landings]);
  // The same object between renders: a new one would configure the native gesture anew during its drag.
  const config = useMemo(
    (): PanGestureConfig => ({
      ...AT_ONCE_WITH_ONE_FINGER,
      onBegin: (event) => {
        const show = (at: Point) => {
          place.setValue(at);
        };
        touch.lift(id, fingerOf(event), { show, land });
      },
      onUpdate: (event) => {
        touch.follow(fingerOf(event));
      },
      // Told also of a finger that went up without one move, for which the pan itself only fails.
      onTouchesUp: ({ changedTouches: [finger] }) => {
        if (finger !== undefined) touch.release(fingerOf(finger));
      },
      // After a release there is nothing left to cancel.
      onFinalize: touch.cancel,
    }),
    [id, touch, place],
  );
  const pan = usePanGesture(config);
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
      <GestureDetector gesture={pan}>
        <View collapsable={false} style={FILL}>
          {renderItem(id, isLifted)}
        </View>
      </GestureDetector>
    </Animated.View>
  );
});

/**
 * The first move of the finger is the drag's: decided on the native side, before the list around takes it.
 * A second finger on an element ends it; one beside the elements does not, and the first drags on. The callbacks run in JS, with the rest of the drag.
 */
const AT_ONCE_WITH_ONE_FINGER = {
  minDistance: 0,
  maxPointers: 1,
  disableReanimated: true,
} as const;
const FILL: ViewStyle = { flexGrow: 1 };
const AT_START: ViewStyle = { position: 'absolute', top: 0, left: 0 };
