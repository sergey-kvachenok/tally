import { APP_ROUTES, LIBRARY_TEST_ID, WITHOUT_GROUP } from '@tally/shared/model';
import { withoutGroupMessage } from '@tally/shared/i18n';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ICON, LinkRow, useCells } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

import { groupTiles, inGroup, ofType, type TypeFilter } from '../lib/filter';
import type { LibraryExercise } from '../lib/library';
import { GroupTile } from './group-tile';

type Props = { readonly exercises: readonly LibraryExercise[]; readonly filter: TypeFilter };

const openWithoutGroup = (): void => {
  router.push(APP_ROUTES.libraryGroup(WITHOUT_GROUP));
};

/** The tiles of the muscle groups, three in a line, and the way to what has no group (requirements 4.1). */
export const GroupTiles = ({ exercises, filter }: Props) => {
  const format = useFormatMessage();
  const { theme } = useTheme();
  const withoutGroup = inGroup(ofType(exercises, filter), WITHOUT_GROUP).length;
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
      {withoutGroup === 0 ? null : (
        <LinkRow
          testID={LIBRARY_TEST_ID.WithoutGroup}
          icon={ICON.Squares}
          label={format(withoutGroupMessage(withoutGroup))}
          onPress={openWithoutGroup}
        />
      )}
    </ScrollView>
  );
};
