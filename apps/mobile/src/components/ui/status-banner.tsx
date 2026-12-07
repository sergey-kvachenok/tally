import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

export type BannerAction = {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
};

type Props = {
  readonly message: string;
  readonly testID: string;
  /** Buttons under the message, in order; none for a banner that only informs. */
  readonly actions: readonly BannerAction[];
  /** While an action runs: the buttons are dimmed and do nothing. */
  readonly disabled?: boolean;
};

/**
 * A persistent bar at the bottom of the app (not a toast: it stays until its cause is gone),
 * on the inverse surface of the toast. The message wraps; each action is a 56 dp button.
 */
export const StatusBanner = ({ message, testID, actions, disabled = false }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: theme.colors.toast,
        paddingTop: theme.spacing.sm,
        paddingBottom: insets.bottom + theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        gap: theme.spacing.xs,
      }}
    >
      <UiText testID={`${testID}-message`} size="label" weight="medium" tone="onToast">
        {message}
      </UiText>
      {actions.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {actions.map((action) => (
            <TapArea
              key={action.testID}
              testID={action.testID}
              accessibilityLabel={action.label}
              accessibilityState={{ disabled }}
              {...(disabled ? {} : { onPress: action.onPress })}
              style={{
                minHeight: theme.touch.actionDp,
                paddingHorizontal: theme.spacing.md,
                opacity: disabled ? theme.opacity.skipped : 1,
              }}
            >
              <UiText size="body" weight="bold" tone="toastAction">
                {action.label}
              </UiText>
            </TapArea>
          ))}
        </View>
      ) : null}
    </View>
  );
};
