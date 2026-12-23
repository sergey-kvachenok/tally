import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

/** The bar under a form that holds its button. */
export const Footer = ({ children }: { readonly children: ReactNode }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { footer, hairline } = theme.layout;
  return (
    <View
      style={{
        paddingTop: footer.top,
        paddingHorizontal: footer.side,
        paddingBottom: footer.bottom + insets.bottom,
        borderTopWidth: hairline,
        borderTopColor: theme.colors.line,
        backgroundColor: theme.colors.background,
      }}
    >
      {children}
    </View>
  );
};
