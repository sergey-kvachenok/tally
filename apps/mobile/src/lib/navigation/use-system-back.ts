import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

/** The system's back does `onBack`, a stable function, while the screen is in front. */
export const useSystemBack = (onBack: () => void): void => {
  useFocusEffect(
    useCallback(() => {
      const pressed = BackHandler.addEventListener('hardwareBackPress', () => {
        onBack();
        return true;
      });
      return () => {
        pressed.remove();
      };
    }, [onBack]),
  );
};
