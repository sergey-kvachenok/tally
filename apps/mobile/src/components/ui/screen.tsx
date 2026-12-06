import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

type Props = { readonly children: ReactNode; readonly testID: string };

/** Themed full-screen container with safe-area padding. Zero domain knowledge. */
export const Screen = ({ children, testID }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      style={[
        styles.root,
        {
          backgroundColor: theme.colors.background,
          paddingTop: insets.top + theme.spacing.md,
          paddingHorizontal: theme.spacing.md,
        },
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({ root: { flex: 1 } });
