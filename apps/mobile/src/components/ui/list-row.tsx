import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { UiText } from './ui-text';

type Props = {
  readonly icon: IconName;
  readonly title: string;
  /** Small, under the title. */
  readonly note?: string | undefined;
  /** The last row of its section has no line under it. */
  readonly isLast: boolean;
  /** What TalkBack says of the whole row, the icon included. */
  readonly accessibilityLabel: string;
  readonly testID: string;
};

/** A row of a list: an icon in a box, then a name on as many lines as it needs. */
export const ListRow = ({ icon, title, note, isLast, accessibilityLabel, testID }: Props) => {
  const { theme } = useTheme();
  const { listRow, border, hairline } = theme.layout;
  const c = theme.colors;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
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
        <Icon name={icon} color={c.text} size="boxed" />
      </View>
      <View style={{ flex: 1 }}>
        <UiText size="item" weight="semiBold">
          {title}
        </UiText>
        {note === undefined ? null : (
          <UiText size="caption" tone="textSecondary">
            {note}
          </UiText>
        )}
      </View>
    </View>
  );
};
