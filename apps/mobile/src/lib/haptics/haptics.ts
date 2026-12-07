import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { HAPTIC, type Haptic } from './haptic-kind';

// Plays the haptics of haptic-kind.ts. Web (screen previews) has none: a no-op there.

export { HAPTIC, type Haptic };

const play = (kind: Haptic): Promise<void> => {
  switch (kind) {
    case HAPTIC.Light:
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    case HAPTIC.Medium:
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    case HAPTIC.Success:
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    case HAPTIC.Signal:
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  }
};

/** Plays a haptic; a device without a vibrator settles quietly (a haptic is never required). */
export const haptic = (kind: Haptic): void => {
  if (Platform.OS === 'web') return;
  play(kind).catch(() => undefined);
};
