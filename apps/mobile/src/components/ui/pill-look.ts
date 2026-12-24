import type { ViewStyle } from 'react-native';

import type { Theme } from '@/lib/theme/tokens';

/** The box of a pill: a bordered one, or a filled one, the main action of its place. */
export const pillLook = (theme: Theme, isFilled: boolean): ViewStyle => {
  const { pill, border } = theme.layout;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    gap: pill.gap,
    paddingHorizontal: isFilled ? pill.filledSide : pill.side,
    borderWidth: isFilled ? 0 : border,
    borderColor: theme.colors.text,
    borderRadius: theme.radii.chip,
    backgroundColor: isFilled ? theme.colors.accent : undefined,
  };
};
