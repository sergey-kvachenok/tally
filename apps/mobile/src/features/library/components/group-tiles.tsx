import { ScrollView, View } from 'react-native';

import { useCells } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

import { groupTiles, type TypeFilter } from '../lib/filter';
import type { LibraryExercise } from '../lib/library';
import { GroupTile } from './group-tile';

type Props = { readonly exercises: readonly LibraryExercise[]; readonly filter: TypeFilter };

/** The tiles of the muscle groups, three in a line (requirements 4.1). */
export const GroupTiles = ({ exercises, filter }: Props) => {
  const { theme } = useTheme();
  const { list, tiles } = theme.layout;
  const { line, cell } = useCells({
    outside: 2 * list.side,
    gap: tiles.gap,
    least: tiles.least,
    most: tiles.inLine,
    lastLine: 'keeps',
  });
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingTop: list.top,
        paddingHorizontal: list.side,
        paddingBottom: list.bottom,
      }}
    >
      <View style={line}>
        {groupTiles(exercises, filter).map(({ group, count }) => (
          <View key={group} style={cell}>
            <GroupTile group={group} count={count} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
};
