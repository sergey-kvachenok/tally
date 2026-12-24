import { type ReactNode, useMemo, useState } from 'react';
import { useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { Measured, Size } from './frames-in-lines';
import { useIsMotionReduced } from './reduced-motion';
import { SortableCell } from './sortable-cell';
import { useSorting } from './use-sorting';

type Look = {
  /** The parent of the elements and the view around each, side by side or one under another (useCells). */
  readonly line: ViewStyle;
  readonly cell: ViewStyle;
  /**
   * The same function between renders, or every element is drawn again. What it draws has `flexGrow: 1`:
   * that gives it the width of its cell while it is measured, and the height of it afterwards.
   */
  readonly renderItem: (id: string, isLifted: boolean) => ReactNode;
};

type Props = Look & {
  /** The same array while the order is. */
  readonly ids: readonly string[];
  /** A drag ended over another order. The list goes on showing `ids`: an order that is not taken goes back. */
  readonly onReorder: (ids: readonly string[]) => void;
};

const Sorted = ({
  ids,
  line,
  cell,
  renderItem,
  onReorder,
  measured,
}: Props & { readonly measured: Measured }) => {
  // Nothing moves by itself before the phone has answered.
  const isMotionReduced = useIsMotionReduced() ?? true;
  const { frames, height, liftedId, touch } = useSorting(ids, measured, onReorder);
  return (
    <View style={[line, { height }]}>
      {ids.map((id) => {
        const frame = frames.get(id);
        return frame === undefined ? null : (
          <SortableCell
            key={id}
            id={id}
            style={cell}
            {...frame}
            isLifted={id === liftedId}
            isMotionReduced={isMotionReduced}
            touch={touch}
            renderItem={renderItem}
          />
        );
      })}
    </View>
  );
};

/**
 * Only a device shows why: in a cell that is a column, an element that grows is measured on Android as high
 * as the space the screen has, not as its content (react-native-web does not do that). In a row it grows
 * in width, and its height stays its own.
 */
const MEASURED_CELL: ViewStyle = { flexDirection: 'row', alignItems: 'flex-start' };

/** The elements as the layout puts them, each as high as it is by itself, until all of them are measured. */
const MeasuredList = (props: Props) => {
  const { ids, line, cell, renderItem } = props;
  const [width, setWidth] = useState<number | null>(null);
  const [sizes, setSizes] = useState<ReadonlyMap<string, Size>>(() => new Map());
  const measured = useMemo(
    () => (width === null || !ids.every((id) => sizes.has(id)) ? null : { width, sizes }),
    [ids, sizes, width],
  );
  if (measured !== null) return <Sorted {...props} measured={measured} />;
  return (
    <View
      // Side by side each is as high as it is by itself; one under another each is as wide as the list.
      style={[line, line.flexDirection === 'row' ? { alignItems: 'flex-start' } : null]}
      onLayout={({ nativeEvent }) => {
        setWidth(nativeEvent.layout.width);
      }}
    >
      {ids.map((id) => (
        <View
          key={id}
          style={[cell, MEASURED_CELL]}
          onLayout={({ nativeEvent }) => {
            const { width: wide, height: high } = nativeEvent.layout;
            setSizes((known) => new Map(known).set(id, { width: wide, height: high }));
          }}
        >
          {renderItem(id, false)}
        </View>
      ))}
    </View>
  );
};

/**
 * Elements the user puts in another order by dragging them: a touch lifts one, it follows the finger, the
 * others make room, and the finger going up ends it. Their sizes are measured once, so an element keeps
 * its height while the list is there; another width of the window or size of the font measures anew.
 */
export const SortableList = (props: Props) => {
  const { width, fontScale } = useWindowDimensions();
  return <MeasuredList key={`${width} ${fontScale}`} {...props} />;
};
