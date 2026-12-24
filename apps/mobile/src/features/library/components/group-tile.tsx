import type { Group } from '@tally/shared/exercise';
import { groupTileMessage } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { memo } from 'react';
import { Keyboard } from 'react-native';

import { Tile } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';

import { useGroupName } from '../hooks/use-group-name';
import { GroupPicture } from './group-picture';

type Props = { readonly group: Group; readonly count: number };

/** A group on the main screen: its picture, its name, how many exercises; a tap opens it. */
export const GroupTile = memo(function GroupTile({ group, count }: Props) {
  const nameOf = useGroupName();
  const format = useFormatMessage();
  return (
    <Tile
      testID={LIBRARY_TEST_ID.group(group.key)}
      name={nameOf(group)}
      corner={String(count)}
      accessibilityLabel={format(groupTileMessage(group, count))}
      onPress={() => {
        // The keyboard of the search field goes away with its screen.
        Keyboard.dismiss();
        router.push(APP_ROUTES.libraryGroup(group.key));
      }}
    >
      <GroupPicture group={group} size="tile" />
    </Tile>
  );
});
