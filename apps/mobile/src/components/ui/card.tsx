import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

/** A bordered group of rows. */
export const Card = ({ children }: { readonly children: ReactNode }) => {
  const { theme } = useTheme();
  const { group, border } = theme.layout;
  return (
    <View
      style={{
        paddingHorizontal: group.side,
        borderWidth: border,
        borderColor: theme.colors.line,
        borderRadius: theme.radii.card,
      }}
    >
      {children}
    </View>
  );
};
