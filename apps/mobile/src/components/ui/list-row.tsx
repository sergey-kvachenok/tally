import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON, type IconName } from './icon-shapes';
import { Mark, type ShownView } from './mark';
import { SignBox } from './sign-box';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type ContentProps = {
  /** In the box at the start of the row: an icon, or a small picture. */
  readonly sign: IconName | ReactElement;
  readonly title: string;
  /** Small, under the title. */
  readonly note?: string | undefined;
  /** The last row of its section has no line under it. */
  readonly isLast: boolean;
  readonly tone: 'text' | 'textSecondary' | 'onAccentSecondary';
  /** What it names is put away: its sign is pale. */
  readonly isMuted: boolean;
  /** What its tap does, at the end of the row; null: nothing says it. */
  readonly end: IconName | null;
};

const Content = ({ sign, title, note, isLast, tone, isMuted, end }: ContentProps) => {
  const { theme } = useTheme();
  const { listRow, hairline } = theme.layout;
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
      <SignBox sign={sign} color={isMuted ? c.text : c[tone]} isMuted={isMuted} />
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
      {end === null ? null : <Icon name={end} color={c.textSecondary} size="end" />}
    </View>
  );
};

type Props = Omit<ContentProps, 'tone' | 'end' | 'isMuted'> & {
  /** What a tap does; the arrow of a row that opens what it names. */
  readonly end?: IconName;
  readonly isMuted?: boolean;
  /** The action at the end of the row, in the place of its arrow. */
  readonly aside?: ReactElement | undefined;
  /** What TalkBack says of the whole row, the icon included. */
  readonly accessibilityLabel: string;
  /** Opens what the row names; without it the row is only read. */
  readonly onPress?: (() => void) | undefined;
  /** The row is new here and marked for a moment; called when the mark is gone. */
  readonly onMarkEnd?: (() => void) | undefined;
  readonly onMarkShown?: ((mark: ShownView) => void) | undefined;
  readonly testID: string;
};

/** A row of a list: a sign in a box, then a name on as many lines as it needs. */
export const ListRow = ({
  accessibilityLabel,
  onPress,
  onMarkEnd,
  onMarkShown,
  testID,
  isLast,
  isMuted = false,
  aside,
  end = ICON.Forward,
  ...rest
}: Props) => {
  const { theme } = useTheme();
  const { listRow, hairline } = theme.layout;
  const isBeside = aside !== undefined;
  // With an action beside it, the line is under both.
  const content = {
    ...rest,
    isMuted,
    isLast: isLast || isBeside,
    end: onPress !== undefined && !isBeside ? end : null,
  };
  const row = (
    <>
      <Content {...content} tone={isMuted ? 'textSecondary' : 'text'} />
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
  const opener = (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      pressedStyle={{ backgroundColor: theme.colors.surface }}
      style={isBeside ? styles.opener : undefined}
    >
      {row}
    </TapArea>
  );
  if (!isBeside) return opener;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: listRow.asideGap,
        borderBottomWidth: isLast ? 0 : hairline,
        borderBottomColor: theme.colors.line,
      }}
    >
      {opener}
      {aside}
    </View>
  );
};

const styles = StyleSheet.create({ opener: { flex: 1, minWidth: 0 } });
