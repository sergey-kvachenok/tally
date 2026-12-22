import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly selected: boolean;
};

/** One choice of several; the chosen one is filled. */
export const Chip = ({ label, onPress, testID, selected }: Props) => {
  const { theme } = useTheme();
  const { chip, border } = theme.layout;
  const c = theme.colors;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      drawnHeight={chip.height}
      style={{
        paddingHorizontal: chip.side,
        borderWidth: border,
        borderRadius: theme.radii.chip,
        borderColor: selected ? c.accent : c.line,
        backgroundColor: selected ? c.accent : undefined,
      }}
    >
      <UiText size="caption" weight="semiBold" tone={selected ? 'onAccent' : 'text'}>
        {label}
      </UiText>
    </TapArea>
  );
};
