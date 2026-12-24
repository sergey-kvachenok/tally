import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON } from './icon-shapes';
import { useChoiceOpacity } from './read-only';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

export type ChipPlace = 'row' | 'section';

type Props = {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly selected: boolean;
  /** What TalkBack says, when it is more than the label. */
  readonly accessibilityLabel?: string;
  /** The user's own value, beside the offered ones: a pen, and a dashed border until it is chosen. */
  readonly isOwn?: boolean;
  /** In a row of a card, or in a section by itself. */
  readonly place?: ChipPlace;
  /** One of several that may be chosen together. */
  readonly isOneOfMany?: boolean;
};

const TEXT_SIZE = { row: 'caption', section: 'small' } as const;

/** One choice of several; a chosen one is filled. */
export const Chip = ({
  label,
  onPress,
  testID,
  selected,
  accessibilityLabel = label,
  isOwn = false,
  place = 'row',
  isOneOfMany = false,
}: Props) => {
  const { theme } = useTheme();
  const { chip, border } = theme.layout;
  const { height, side, gap } = chip[place];
  const c = theme.colors;
  // The chips of a choice stand this close to each other, in a line and between the lines.
  const half = gap / 2;
  const opacityOf = useChoiceOpacity();
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      {...(isOneOfMany
        ? { accessibilityRole: 'checkbox', accessibilityState: { checked: selected } }
        : { accessibilityState: { selected } })}
      onPress={onPress}
      drawnHeight={height}
      room={{ top: half, right: half, bottom: half, left: half }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: chip.iconGap,
        paddingHorizontal: side,
        borderWidth: border,
        borderStyle: isOwn && !selected ? 'dashed' : 'solid',
        borderRadius: theme.radii.chip,
        borderColor: selected ? c.accent : c.line,
        backgroundColor: selected ? c.accent : undefined,
        opacity: opacityOf(selected),
      }}
    >
      {isOwn ? <Icon name={ICON.Pen} color={selected ? c.onAccent : c.text} size="chip" /> : null}
      <UiText size={TEXT_SIZE[place]} weight="semiBold" tone={selected ? 'onAccent' : 'text'}>
        {label}
      </UiText>
    </TapArea>
  );
};
