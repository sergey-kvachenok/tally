import { useCallback, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/**
 * Keeps what is on the screen of a list in its place when the list gets shorter under it, as by a type
 * chosen in a head that scrolls with the rows: the content ends no higher than the lowest thing in sight
 * where the user left the list. Taken when a scroll ends, so it is there before the tap.
 */
export const useSteadyEnd = () => {
  const [minHeight, setMinHeight] = useState(0);
  const onEnd = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    setMinHeight(nativeEvent.contentOffset.y + nativeEvent.layoutMeasurement.height);
  }, []);
  return { minHeight, onEnd };
};
