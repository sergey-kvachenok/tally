import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

type Props = { readonly title: string; readonly children: ReactNode; readonly testID: string };

/** A themed full screen under its title, below the status bar. Zero domain knowledge. */
export const Screen = ({ title, children, testID }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { top, right, bottom, left } = theme.layout.header;
  return (
    <View
      testID={testID}
      style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}
    >
      <View
        style={{ paddingTop: top, paddingRight: right, paddingBottom: bottom, paddingLeft: left }}
      >
        <UiText size="title" weight="heading" heading>
          {title}
        </UiText>
      </View>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({ root: { flex: 1 } });
