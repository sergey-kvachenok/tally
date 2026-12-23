import { type LibraryGroup, WITHOUT_GROUP } from '@tally/shared/model';
import { View } from 'react-native';

import { Icon, ICON, UiText } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

import { GroupFigure } from './group-figure';

type Props = {
  readonly group: LibraryGroup;
  /** How many exercises are listed, in words. */
  readonly count: string;
};

/** The head of a group's screen: the figure on its box (without a group, the sign of all), and the number of exercises beside it. */
export const GroupHead = ({ group, count }: Props) => {
  const { theme } = useTheme();
  const { side, bottom, gap, box } = theme.layout.listHead;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap,
        paddingHorizontal: side,
        paddingBottom: bottom,
      }}
    >
      <View
        style={{
          ...box,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radii.tile,
          backgroundColor: theme.colors.surface,
        }}
      >
        {group === WITHOUT_GROUP ? (
          <Icon name={ICON.Squares} color={theme.colors.text} />
        ) : (
          <GroupFigure group={group} size="head" />
        )}
      </View>
      <UiText weight="semiBold" tone="textSecondary" style={{ flex: 1 }}>
        {count}
      </UiText>
    </View>
  );
};
