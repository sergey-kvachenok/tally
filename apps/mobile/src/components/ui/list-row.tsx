import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON, type IconName } from './icon-shapes';
import { Mark, type ShownView } from './mark';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type ContentProps = {
  readonly icon: IconName;
  readonly title: string;
  /** Small, under the title. */
  readonly note?: string | undefined;
  /** The last row of its section has no line under it. */
  readonly isLast: boolean;
  readonly tone: 'text' | 'onAccentSecondary';
  readonly isLink: boolean;
};

const Content = ({ icon, title, note, isLast, tone, isLink }: ContentProps) => {
  const { theme } = useTheme();
  const { listRow, border, hairline } = theme.layout;
  const c = theme.colors;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: listRow.gap,
        minHeight: listRow.minHeight,
        paddingVertical: listRow.padding,
        borderBottomWidth: isLast ? 0 : hairline,
        borderBottomColor: c.line,
      }}
    >
      <View
        style={{
          width: listRow.box,
          height: listRow.box,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: border,
          borderColor: c.line,
          borderRadius: theme.radii.control,
        }}
      >
        <Icon name={icon} color={c[tone]} size="boxed" />
      </View>
      <View style={{ flex: 1 }}>
        <UiText size="item" weight="semiBold" tone={tone}>
          {title}
        </UiText>
        {note === undefined ? null : (
          <UiText size="caption" tone="textSecondary">
            {note}
          </UiText>
        )}
      </View>
      {isLink ? <Icon name={ICON.Forward} color={c.textSecondary} size="end" /> : null}
    </View>
  );
};

type Props = Omit<ContentProps, 'tone' | 'isLink'> & {
  /** What TalkBack says of the whole row, the icon included. */
  readonly accessibilityLabel: string;
  /** Opens what the row names; without it the row is only read. */
  readonly onPress?: (() => void) | undefined;
  /** The row is new here and marked for a moment; called when the mark is gone. */
  readonly onMarkEnd?: (() => void) | undefined;
  readonly onMarkShown?: ((mark: ShownView) => void) | undefined;
  readonly testID: string;
};

/** A row of a list: an icon in a box, then a name on as many lines as it needs. */
export const ListRow = ({
  accessibilityLabel,
  onPress,
  onMarkEnd,
  onMarkShown,
  testID,
  ...rest
}: Props) => {
  const { theme } = useTheme();
  const content = { ...rest, isLink: onPress !== undefined };
  const row = (
    <>
      <Content {...content} tone="text" />
      {onMarkEnd === undefined ? null : (
        <Mark onEnd={onMarkEnd} onShown={onMarkShown}>
          <Content {...content} tone="onAccentSecondary" />
        </Mark>
      )}
    </>
  );
  if (onPress === undefined)
    return (
      <View testID={testID} accessible accessibilityLabel={accessibilityLabel}>
        {row}
      </View>
    );
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      pressedStyle={{ backgroundColor: theme.colors.surface }}
    >
      {row}
    </TapArea>
  );
};
