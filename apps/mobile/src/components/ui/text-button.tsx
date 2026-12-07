import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { type TextTone, UiText } from './ui-text';

type Props = {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly accessibilityLabel?: string;
  readonly tone?: TextTone;
  readonly onLongPress?: () => void;
};

/** A quiet action in words ("+ set", "Bring back"; icons: IconButton): 48 dp zone. */
export const TextButton = ({
  label,
  onPress,
  testID,
  accessibilityLabel,
  tone,
  onLongPress,
}: Props) => {
  const { theme } = useTheme();
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      {...(onLongPress === undefined ? {} : { onLongPress })}
      style={{ alignItems: 'center', paddingHorizontal: theme.spacing.sm }}
    >
      <UiText size="body" weight="semiBold" tone={tone ?? 'textSecondary'}>
        {label}
      </UiText>
    </TapArea>
  );
};
