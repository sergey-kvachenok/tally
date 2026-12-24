import type { Group } from '@tally/shared/exercise';
import { View } from 'react-native';

import { UiText } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

import { GroupPicture } from './group-picture';

type Props = {
  readonly group: Group;
  /** How many exercises are listed, in words. */
  readonly count: string;
};

/** The head of a group's screen: its picture on a box, and the number of exercises beside it. */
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
        <GroupPicture group={group} size="head" />
      </View>
      <UiText weight="semiBold" tone="textSecondary" style={{ flex: 1 }}>
        {count}
      </UiText>
    </View>
  );
};
