import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly message: string;
  readonly testID: string;
  /** The action ("Undo"); omitted for a toast that only informs. */
  readonly action?: { readonly label: string; readonly onPress: () => void };
  /** A second line of controls under the message (skip reason chips). */
  readonly children?: ReactNode;
};

/**
 * The bottom toast: an inverse surface above everything, the message and "Undo" on one line,
 * optional chips under it. The host owns its 5-second lifetime.
 */
export const UndoToast = ({ message, testID, action, children }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: theme.spacing.md,
        right: theme.spacing.md,
        bottom: insets.bottom + theme.spacing.md,
        borderRadius: theme.radii.card,
        backgroundColor: theme.colors.toast,
        paddingLeft: theme.spacing.md,
        paddingVertical: theme.spacing.xs,
        gap: theme.spacing.xs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: theme.touch.minDp }}>
        <UiText size="label" weight="medium" tone="onToast" style={{ flex: 1 }}>
          {message}
        </UiText>
        {action ? (
          <TapArea
            testID={`${testID}-action`}
            accessibilityLabel={action.label}
            onPress={action.onPress}
            style={{ paddingHorizontal: theme.spacing.md }}
          >
            <UiText size="label" weight="bold" tone="toastAction">
              {action.label}
            </UiText>
          </TapArea>
        ) : null}
      </View>
      {children}
    </View>
  );
};
