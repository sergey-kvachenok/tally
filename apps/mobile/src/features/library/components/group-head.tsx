import { EXERCISE_TYPE, type LibraryGroup } from '@tally/shared/model';
import { View } from 'react-native';

import { Icon, ICON, UiText } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

import { TYPE_ICON } from '../constants';
import { isMuscleGroup } from '../lib/groups';
import { GroupFigure } from './group-figure';

type Props = {
  readonly group: LibraryGroup;
  /** How many exercises are listed, in words. */
  readonly count: string;
};

/** The head of a group's screen: the figure on its box (of cardio the sign of its type, without a group the sign of all), and the number of exercises beside it. */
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
        {isMuscleGroup(group) ? (
          <GroupFigure group={group} size="head" />
        ) : (
          <Icon
            name={group === EXERCISE_TYPE.Cardio ? TYPE_ICON[group] : ICON.Squares}
            color={theme.colors.textSecondary}
          />
        )}
      </View>
      <UiText weight="semiBold" tone="textSecondary" style={{ flex: 1 }}>
        {count}
      </UiText>
    </View>
  );
};
