import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, StyleSheet, View } from 'react-native';

import { PART_TEST_ID } from './part-test-ids';
import { TapArea } from './tap-area';
import { useWindowTurn } from './window-turn';

type Props = {
  /** What TalkBack calls the way out. */
  readonly closeLabel: string;
  /** Also a tap beside what it shows and the system's back. */
  readonly onClose: () => void;
  /** It is on the screen: a field in it may take the focus, and the keyboard comes. May be said again. */
  readonly onShown?: (() => void) | undefined;
  /** Something is typed in it: it stays above the keyboard. */
  readonly hasField?: boolean;
  /** Dims the screen under it. */
  readonly scrim?: string;
  /** Of what it shows; the area beside it has its own, made of this one. */
  readonly testID: string;
  readonly children: ReactNode;
};

/**
 * What is shown over the screen until it is answered or left. It is a window of its own, so TalkBack
 * stays in it; it does not move, so there is no motion to reduce.
 */
export const Overlay = ({
  closeLabel,
  onClose,
  onShown,
  hasField = false,
  scrim,
  testID,
  children,
}: Props) => {
  const { isVisible, onShow } = useWindowTurn(hasField, onShown);
  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onShow={onShow}
    >
      <KeyboardAvoidingView behavior="padding" enabled={hasField} style={styles.screen}>
        {/* TalkBack goes out by the system's back or by a button, so this one is only for a finger. */}
        <View aria-hidden style={StyleSheet.absoluteFill}>
          <TapArea
            testID={PART_TEST_ID.outside(testID)}
            accessibilityLabel={closeLabel}
            onPress={onClose}
            pressedStyle={styles.outsidePressed}
            style={[styles.outside, { backgroundColor: scrim }]}
          >
            {null}
          </TapArea>
        </View>
        {children}
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  outside: { flex: 1 },
  /** It is the screen that is touched, not a control: a touch changes nothing on it. */
  outsidePressed: {},
});
