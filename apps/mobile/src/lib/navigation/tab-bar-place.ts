import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { create } from 'zustand';

// A screen of a tab may take the place of the tab bar for its own button.

const useTabBarPlace = create<{ readonly isTaken: boolean }>()(() => ({ isTaken: false }));

export const useIsTabBarShown = (): boolean => useTabBarPlace(({ isTaken }) => !isTaken);

/** Hides the tab bar while the screen is in front and `isTaken`. */
export const useTabBarPlaceTaken = (isTaken: boolean): void => {
  useFocusEffect(
    useCallback(() => {
      if (!isTaken) return undefined;
      useTabBarPlace.setState({ isTaken: true });
      return () => {
        useTabBarPlace.setState({ isTaken: false });
      };
    }, [isTaken]),
  );
};
