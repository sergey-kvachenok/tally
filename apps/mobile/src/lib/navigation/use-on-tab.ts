import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';

/** What of the tabs' navigation object is used: a tap on the tab the screen is in. */
type TabPresses = {
  readonly addListener: (event: 'tabPress', listener: () => void) => () => void;
};

/** Calls `onTab`, a stable function, on a tap on any tab, the screen's own too. */
export const useOnTab = (onTab: () => void): void => {
  const navigation = useNavigation<{ readonly getParent: () => TabPresses | undefined }>();
  useFocusEffect(
    useCallback(() => {
      const stopWatching = navigation.getParent()?.addListener('tabPress', onTab);
      return () => {
        stopWatching?.();
        // Another tab took the screen out of the front.
        onTab();
      };
    }, [navigation, onTab]),
  );
};
