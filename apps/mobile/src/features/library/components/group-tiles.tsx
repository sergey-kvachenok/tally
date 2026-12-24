import { APP_ROUTES, LIBRARY_TEST_ID, WITHOUT_GROUP } from '@tally/shared/model';
import { withoutGroupMessage } from '@tally/shared/i18n';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ICON, LinkRow, useCells } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

import { groupTiles, listIn, ofType, type TypeFilter } from '../lib/filter';
import type { Library } from '../lib/library';
import { GroupTile } from './group-tile';
import { NewGroupTile } from './new-group-tile';

type Props = { readonly library: Library; readonly filter: TypeFilter };

const openWithoutGroup = (): void => {
  router.push(APP_ROUTES.libraryGroup(WITHOUT_GROUP));
};

/** The tiles of the groups, three in a line, and the way to what has no group (requirements 4.1). */
export const GroupTiles = ({ library, filter }: Props) => {
  const format = useFormatMessage();
  const { theme } = useTheme();
  const withoutGroup = ofType(listIn(library, WITHOUT_GROUP)?.exercises ?? [], filter).length;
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
        {groupTiles(library, filter).map(({ group, count }) => (
          <View key={group.key} style={cell}>
            <GroupTile group={group} count={count} />
          </View>
        ))}
        {filter === null ? (
          <View style={cell}>
            <NewGroupTile />
          </View>
        ) : null}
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
