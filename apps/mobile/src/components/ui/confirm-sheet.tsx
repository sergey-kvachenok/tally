import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { inactiveLabel } from './inactive-label';
import { PART_TEST_ID } from './part-test-ids';
import { PrimaryButton } from './primary-button';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  /** The question. */
  readonly title: string;
  /** What will happen, a line for each thing. */
  readonly lines: readonly { readonly icon: IconName; readonly text: string }[];
  readonly cancelLabel: string;
  /** Also a tap beside the sheet and the system's back. */
  readonly onCancel: () => void;
  readonly action: {
    readonly label: string;
    /** It takes something away. */
    readonly isWarning?: boolean;
    readonly onPress: () => void;
    /** Why it cannot run now: it takes no tap, and the reason is under it. */
    readonly reason?: string;
  };
  readonly testID: string;
};

/**
 * What is asked before an action that is big or cannot be put back: the question, what will happen
 * and two buttons, over the bottom of the screen. It is a window of its own, so TalkBack stays in it.
 * It does not move, so there is no motion to reduce; with a large system font it scrolls.
 */
export const ConfirmSheet = ({ title, lines, cancelLabel, onCancel, action, testID }: Props) => {
  const { theme } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const fontScale = Math.max(useWindowDimensions().fontScale, 1);
  const { sheet, outlinedButton } = theme.layout;
  const { label, isWarning = false, reason } = action;
  const place = ({ share, least }: { readonly share: number; readonly least: number }) => ({
    flexGrow: share,
    flexBasis: 0,
    minWidth: least * fontScale,
  });
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.screen}>
        {/* TalkBack has the way out as a button, so this one is only for a finger. */}
        <View aria-hidden style={StyleSheet.absoluteFill}>
          <TapArea
            testID={PART_TEST_ID.outside(testID)}
            accessibilityLabel={cancelLabel}
            onPress={onCancel}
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
            <UiText size="sheetTitle" weight="heading" heading>
              {title}
            </UiText>
            <View
              style={{
                gap: sheet.lines.gap,
                marginTop: sheet.lines.top,
                marginBottom: sheet.lines.bottom,
              }}
            >
              {lines.map(({ icon, text }) => (
                <View key={text} style={[styles.line, { gap: sheet.lines.iconGap }]}>
                  <View style={{ marginTop: sheet.lines.iconTop }}>
                    <Icon name={icon} color={theme.colors.text} size="boxed" />
                  </View>
                  <UiText size="sheetLine" style={styles.lineText}>
                    {text}
                  </UiText>
                </View>
              ))}
            </View>
            <View style={[styles.buttons, { gap: sheet.buttons.gap }]}>
              <View style={place(sheet.buttons.cancel)}>
                <PrimaryButton
                  testID={PART_TEST_ID.cancel(testID)}
                  label={cancelLabel}
                  look="bordered"
                  side={sheet.buttons.side}
                  onPress={onCancel}
                />
              </View>
              <View style={place(sheet.buttons.action)}>
                <PrimaryButton
                  testID={PART_TEST_ID.action(testID)}
                  label={label}
                  {...(reason === undefined
                    ? {}
                    : { accessibilityLabel: inactiveLabel(label, reason) })}
                  look={isWarning ? 'warning' : 'accent'}
                  isInactive={reason !== undefined}
                  side={sheet.buttons.side}
                  onPress={action.onPress}
                />
              </View>
            </View>
            {reason === undefined ? null : (
              <UiText
                size="caption"
                tone="textSecondary"
                style={{ marginTop: outlinedButton.reasonGap }}
              >
                {reason}
              </UiText>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  outside: { flex: 1 },
  /** It is the screen that is dimmed, not a control: a touch changes nothing on it. */
  outsidePressed: {},
  scroll: { flexGrow: 0 },
  line: { flexDirection: 'row', alignItems: 'flex-start' },
  lineText: { flex: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap' },
});
