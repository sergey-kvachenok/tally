import type { MuscleGroup } from '@tally/shared/model';
import { View } from 'react-native';

import { UiText } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

import { GroupFigure } from './group-figure';

type Props = {
  readonly group: MuscleGroup;
  /** How many exercises are listed, in words. */
  readonly count: string;
};

/** The head of a group's screen: the figure on its box, and the number of exercises under it. */
export const GroupHead = ({ group, count }: Props) => {
  const { theme } = useTheme();
  const { gap, box } = theme.layout.listHead;
  return (
    <View style={{ alignItems: 'center', gap }}>
      <View
        style={{
          ...box,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radii.tile,
          backgroundColor: theme.colors.surface,
        }}
      >
        <GroupFigure group={group} size="head" />
      </View>
      <UiText size="listCount" weight="bold" tone="textSecondary">
        {count}
      </UiText>
    </View>
  );
};
