import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import type { IconName } from './icon-shapes';
import { inactiveLabel } from './inactive-label';
import { OutlinedButton } from './outlined-button';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** What is missing for the action. */
  readonly reason: string;
  readonly icon?: IconName;
  readonly testID: string;
};

/** An action that cannot run now, with its reason under it; TalkBack says the two together. */
export const InactiveAction = ({ label, reason, icon, testID }: Props) => {
  const { theme } = useTheme();
  return (
    <View style={{ gap: theme.layout.outlinedButton.reasonGap }}>
      <OutlinedButton
        testID={testID}
        label={label}
        accessibilityLabel={inactiveLabel(label, reason)}
        {...(icon === undefined ? {} : { icon })}
      />
      <UiText size="caption" tone="textSecondary">
        {reason}
      </UiText>
    </View>
  );
};
