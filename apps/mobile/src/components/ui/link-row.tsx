import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON, type IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly icon: IconName;
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
};

/** A dashed row that leads to one more list. */
export const LinkRow = ({ icon, label, onPress, testID }: Props) => {
  const { theme } = useTheme();
  const { linkRow, border } = theme.layout;
  const c = theme.colors;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      onPress={onPress}
      pressedStyle={{ backgroundColor: c.surface }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: linkRow.gap,
        minHeight: linkRow.minHeight,
        marginTop: linkRow.top,
        paddingHorizontal: linkRow.side,
        borderWidth: border,
        borderStyle: 'dashed',
        borderColor: c.line,
        borderRadius: theme.radii.button,
      }}
    >
      <Icon name={icon} color={c.textSecondary} />
      <UiText weight="semiBold" tone="textSecondary" style={{ flex: 1 }}>
        {label}
      </UiText>
      <Icon name={ICON.Forward} color={c.textSecondary} />
    </TapArea>
  );
};
