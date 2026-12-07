import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated } from 'react-native';

import { useReducedMotion } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly when: boolean;
  readonly children: ReactNode;
};

/**
 * Grey placeholder digits turning into the fact (requirements "«✓» на строке без значений"):
 * the content sits in a row; when `when` becomes true it fades from the placeholder's opacity to full. Off under
 * reduced motion.
 */
export const FadeIn = ({ when, children }: Props) => {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const was = useRef(when);
  useEffect(() => {
    if (when && !was.current && !reduced) {
      opacity.setValue(theme.opacity.placeholder);
      Animated.timing(opacity, {
        toValue: 1,
        duration: theme.motion.settleMs,
        useNativeDriver: true,
      }).start();
    }
    was.current = when;
  }, [when, reduced, opacity, theme]);
  const faded = useMemo(
    () => ({ opacity, flexDirection: 'row' as const, alignItems: 'center' as const }),
    [opacity],
  );
  return <Animated.View style={faded}>{children}</Animated.View>;
};
