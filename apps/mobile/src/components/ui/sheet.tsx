import type { ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { Overlay } from './overlay';

type Props = Omit<ComponentProps<typeof Overlay>, 'scrim'>;

/** Something asked over the bottom of the screen; with a large system font it scrolls. */
export const Sheet = ({ testID, children, ...overlay }: Props) => {
  const { theme } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { sheet } = theme.layout;
  return (
    <Overlay {...overlay} testID={testID} scrim={theme.colors.scrim}>
      <View
        testID={testID}
        accessibilityViewIsModal
        style={{
          maxHeight: sheet.maxHeight,
          // What scrolls stays inside the round corners.
          overflow: 'hidden',
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: sheet.radius,
          borderTopRightRadius: sheet.radius,
        }}
      >
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingTop: sheet.top,
            paddingHorizontal: sheet.side,
            paddingBottom: sheet.bottom + bottom,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: sheet.grip.width,
              height: sheet.grip.height,
              marginBottom: sheet.grip.bottom,
              borderRadius: sheet.grip.radius,
              backgroundColor: theme.colors.line,
            }}
          />
          {children}
        </ScrollView>
      </View>
    </Overlay>
  );
};

const styles = StyleSheet.create({ scroll: { flexGrow: 0 } });
