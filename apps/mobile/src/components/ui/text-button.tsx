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
  /** A glyph (‹, ⋯) reads at title size. */
  readonly glyph?: boolean;
};

/** A quiet action in words ("+ set", "Bring back", a glyph like "‹" or "⋯"): 48 dp zone. */
export const TextButton = ({
  label,
  onPress,
  testID,
  accessibilityLabel,
  tone,
  onLongPress,
  glyph = false,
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
      <UiText size={glyph ? 'title' : 'body'} weight="semiBold" tone={tone ?? 'textSecondary'}>
        {label}
      </UiText>
    </TapArea>
  );
};
