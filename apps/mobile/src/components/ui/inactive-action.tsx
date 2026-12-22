import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { inactiveLabel } from './inactive-label';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** What is missing for the action. */
  readonly reason: string;
  readonly testID: string;
};

/** An action that cannot run now, with its reason under it; TalkBack says the two together. */
export const InactiveAction = ({ label, reason, testID }: Props) => {
  const { theme } = useTheme();
  const { outlinedButton, border } = theme.layout;
  return (
    <View style={{ gap: outlinedButton.reasonGap }}>
      <TapArea
        testID={testID}
        accessibilityLabel={inactiveLabel(label, reason)}
        disabled
        style={{
          minHeight: outlinedButton.minHeight,
          alignItems: 'center',
          padding: theme.spacing.sm,
          borderWidth: border,
          borderColor: theme.colors.text,
          borderRadius: theme.radii.button,
          opacity: theme.opacity.inactive,
        }}
      >
        <UiText size="outlined" weight="bold" style={{ textAlign: 'center' }}>
          {label}
        </UiText>
      </TapArea>
      <UiText size="caption" tone="textSecondary">
        {reason}
      </UiText>
    </View>
  );
};
