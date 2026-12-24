import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** What TalkBack says, when it is more than the label. */
  readonly accessibilityLabel?: string;
  readonly onPress: () => void;
  readonly isInactive?: boolean;
  /** How far its touch zone may grow to a side where another control stands. */
  readonly room?: number;
  readonly testID: string;
};

/** A small filled button in a box that says something: what the user can do about it. */
export const SmallAction = ({
  label,
  accessibilityLabel = label,
  onPress,
  isInactive = false,
  room,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { actions } = theme.layout.notice;
  const { size, line } = theme.type.notice;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={isInactive}
      drawnHeight={size * line + 2 * actions.padding}
      {...(room === undefined ? {} : { room: { left: room, right: room } })}
      style={{
        paddingHorizontal: actions.side,
        borderRadius: theme.radii.chip,
        backgroundColor: theme.colors.accent,
        opacity: isInactive ? theme.opacity.inactive : 1,
      }}
    >
      <UiText size="notice" weight="bold" tone="onAccent">
        {label}
      </UiText>
    </TapArea>
  );
};
