import { type ReactNode, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';

import { MARK_MS } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  /** What is marked, in the colours of the mark. */
  readonly children: ReactNode;
  /** The mark is gone. */
  readonly onEnd: () => void;
};

const FADE = Easing.out((part) => Easing.ease(part));

/** Marks what lies under it for a moment and fades; with reduced motion it stays as long and is gone at once. */
export const Mark = ({ children, onEnd }: Props) => {
  const { theme } = useTheme();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let isGone = false;
    const end = ({ finished }: { readonly finished: boolean }) => {
      if (finished) onEnd();
    };
    const start = (isStill: boolean) => {
      if (isGone) return;
      const time = isStill ? { delay: MARK_MS, duration: 0 } : { duration: MARK_MS };
      Animated.timing(opacity, { toValue: 0, ...time, easing: FADE, useNativeDriver: true }).start(
        (result) => {
          end(result);
        },
      );
    };
    AccessibilityInfo.isReduceMotionEnabled().then(
      (isStill) => {
        start(isStill);
      },
      () => {
        start(true);
      },
    );
    return () => {
      isGone = true;
      opacity.stopAnimation();
    };
  }, [opacity, onEnd]);
  return (
    <Animated.View
      // The same row is under it.
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        { opacity, backgroundColor: theme.colors.accentSecondary, pointerEvents: 'none' },
      ]}
    >
      {children}
    </Animated.View>
  );
};
