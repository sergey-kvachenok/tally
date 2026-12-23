import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON } from './icon-shapes';
import { inactiveLabel } from './inactive-label';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** What TalkBack says, when it is more than the label. */
  readonly accessibilityLabel?: string;
  /** Under a list across the screen, or inside a card. */
  readonly place: 'list' | 'card';
  readonly onPress: () => void;
  /** Why it is inactive, said under it; null while it is not. */
  readonly reason?: string | null;
  readonly testID: string;
};

/** A dashed button that adds one more of what is over it. */
export const AddButton = ({
  label,
  accessibilityLabel = label,
  place,
  onPress,
  reason = null,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { addButton, border } = theme.layout;
  const { minHeight, gap, side, padding } = addButton[place];
  return (
    <View style={{ gap: addButton.reasonTop }}>
      <TapArea
        testID={testID}
        accessibilityLabel={
          reason === null ? accessibilityLabel : inactiveLabel(accessibilityLabel, reason)
        }
        onPress={onPress}
        disabled={reason !== null}
        pressedStyle={{ backgroundColor: theme.colors.surface }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap,
          minHeight,
          paddingHorizontal: side,
          paddingVertical: padding,
          borderWidth: border,
          borderStyle: 'dashed',
          borderColor: theme.colors.text,
          borderRadius: place === 'list' ? theme.radii.button : theme.radii.control,
          opacity: reason === null ? 1 : theme.opacity.inactive,
        }}
      >
        <Icon name={ICON.Plus} color={theme.colors.text} />
        <UiText
          size={place === 'list' ? 'outlined' : 'body'}
          weight="bold"
          style={{ flexShrink: 1, textAlign: 'center' }}
        >
          {label}
        </UiText>
      </TapArea>
      {reason === null ? null : (
        <UiText size="caption" tone="textSecondary">
          {reason}
        </UiText>
      )}
    </View>
  );
};
