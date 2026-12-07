import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { useReducedMotion } from './use-reduced-motion';

type Props = {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly testID: string;
  /** TalkBack label of the dimmed area that closes the sheet. */
  readonly closeLabel: string;
  readonly children: ReactNode;
};

/** A bottom sheet over the screen: picking and searching never leave it (UI principles). */
export const BottomSheet = ({ visible, onClose, testID, closeLabel, children }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? 'none' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: theme.colors.scrim }}
      >
        <Pressable
          testID={`${testID}-scrim`}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          testID={testID}
          style={{
            maxHeight: `${String(theme.layout.sheetMaxShare * 100)}%`,
            backgroundColor: theme.colors.background,
            borderTopLeftRadius: theme.radii.card * 2,
            borderTopRightRadius: theme.radii.card * 2,
            paddingHorizontal: theme.spacing.md,
            paddingTop: theme.spacing.sm,
            paddingBottom: insets.bottom + theme.spacing.md,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: theme.layout.sheetGrip.width,
              height: theme.layout.sheetGrip.height,
              borderRadius: theme.layout.sheetGrip.height,
              backgroundColor: theme.colors.line,
              marginBottom: theme.spacing.md,
            }}
          />
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
