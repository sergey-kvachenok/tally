import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { PART_TEST_ID } from './part-test-ids';
import { TapArea } from './tap-area';

type Props = {
  /** What TalkBack calls the way out. */
  readonly closeLabel: string;
  /** Also a tap beside the sheet and the system's back. */
  readonly onClose: () => void;
  /** It has its place on the screen: a field in it may take the focus. */
  readonly onShown?: () => void;
  /** Something is typed in it: it stays above the keyboard. */
  readonly hasField?: boolean;
  readonly children: ReactNode;
  readonly testID: string;
};

/**
 * Something asked over the bottom of the screen. It is a window of its own, so TalkBack stays in it. It
 * does not move, so there is no motion to reduce; with a large system font it scrolls.
 */
export const Sheet = ({
  closeLabel,
  onClose,
  onShown,
  hasField = false,
  children,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { sheet } = theme.layout;
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onShow={onShown}
    >
      <KeyboardAvoidingView behavior="padding" enabled={hasField} style={styles.screen}>
        {/* TalkBack has the way out as a button, so this one is only for a finger. */}
        <View aria-hidden style={StyleSheet.absoluteFill}>
          <TapArea
            testID={PART_TEST_ID.outside(testID)}
            accessibilityLabel={closeLabel}
            onPress={onClose}
            pressedStyle={styles.outsidePressed}
            style={[styles.outside, { backgroundColor: theme.colors.scrim }]}
          >
            {null}
          </TapArea>
        </View>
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
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  outside: { flex: 1 },
  /** It is the screen that is dimmed, not a control: a touch changes nothing on it. */
  outsidePressed: {},
  scroll: { flexGrow: 0 },
});
