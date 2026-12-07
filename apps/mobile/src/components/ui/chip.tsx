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
  /** On the dark toast: chips take the toast's colours. */
  readonly onToast?: boolean;
};

/** A choice chip: a 48 dp touch zone around a compact pill; selected = accent fill. */
export const Chip = ({
  label,
  onPress,
  testID,
  selected = false,
  accessibilityLabel,
  onToast,
}: Props) => {
  const { theme } = useTheme();
  const c = theme.colors;
  const toast = onToast === true;
  const ground = selected ? (toast ? c.toastAction : c.accent) : toast ? c.toast : c.surfaceRaised;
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
          backgroundColor: ground,
          borderRadius: theme.radii.chip,
          borderWidth: theme.layout.hairline,
          borderColor: toast ? c.onToast : c.line,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: theme.spacing.xs,
        }}
      >
        <UiText
          size="label"
          weight="semiBold"
          tone={selected ? 'onAccent' : toast ? 'onToast' : 'text'}
          style={selected && toast ? { color: c.toast } : undefined}
        >
          {label}
        </UiText>
      </View>
    </TapArea>
  );
};
