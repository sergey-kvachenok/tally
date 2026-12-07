import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly selected?: boolean;
  readonly accessibilityLabel?: string;
};

/** A choice chip: a 48 dp touch zone around a compact pill; selected = accent fill. */
export const Chip = ({ label, onPress, testID, selected = false, accessibilityLabel }: Props) => {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ alignItems: 'center' }}
    >
      <View
        style={{
          backgroundColor: selected ? c.accent : c.surfaceRaised,
          borderRadius: theme.radii.chip,
          borderWidth: theme.layout.hairline,
          borderColor: c.line,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: theme.spacing.xs,
        }}
      >
        <UiText size="label" weight="semiBold" tone={selected ? 'onAccent' : 'text'}>
          {label}
        </UiText>
      </View>
    </TapArea>
  );
};
