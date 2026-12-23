import { useTheme } from '@/lib/theme/use-theme';
import type { Theme } from '@/lib/theme/tokens';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';

type Props = {
  readonly icon: IconName;
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly size?: keyof Theme['layout']['iconButton'];
  readonly tone?: 'text' | 'textSecondary';
  /** The main action of its place: on a filled circle. */
  readonly isFilled?: boolean;
};

/** A round button that is an icon alone; `label` is what TalkBack says. */
export const IconButton = ({
  icon,
  label,
  onPress,
  testID,
  size = 'alone',
  tone = 'text',
  isFilled = false,
}: Props) => {
  const { theme } = useTheme();
  const side = theme.layout.iconButton[size];
  const c = theme.colors;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      onPress={onPress}
      drawnHeight={side}
      style={{
        width: side,
        alignItems: 'center',
        borderRadius: side / 2,
        backgroundColor: isFilled ? c.accent : undefined,
      }}
      {...(isFilled ? {} : { pressedStyle: { backgroundColor: c.surface } })}
    >
      <Icon name={icon} color={isFilled ? c.onAccentIcon : c[tone]} />
    </TapArea>
  );
};
