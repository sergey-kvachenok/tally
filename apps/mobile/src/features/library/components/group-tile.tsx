import { groupTileMessage } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID, type MuscleGroup } from '@tally/shared/model';
import { router } from 'expo-router';
import { memo } from 'react';
import { Keyboard } from 'react-native';

import { Tile } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

import { GROUP_LABEL } from '../constants';
import { GroupFigure } from './group-figure';

type Props = { readonly group: MuscleGroup; readonly count: number };

/** A muscle group on the main screen: its figure, its name, how many exercises; a tap opens it. */
export const GroupTile = memo(function GroupTile({ group, count }: Props) {
  const t = useMessages();
  const format = useFormatMessage();
  return (
    <Tile
      testID={LIBRARY_TEST_ID.group(group)}
      name={t(GROUP_LABEL[group])}
      corner={String(count)}
      accessibilityLabel={format(groupTileMessage(GROUP_LABEL[group], count))}
      onPress={() => {
        // The keyboard of the search field goes away with its screen.
        Keyboard.dismiss();
        router.push(APP_ROUTES.libraryGroup(group));
      }}
    >
      <GroupFigure group={group} size="tile" />
    </Tile>
  );
});
