import { hasRoomForSet } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_SETS_MAX } from '@tally/shared/model';
import { View } from 'react-native';

import { AddButton, PART_TEST_ID, useIsReadOnly } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { ListedSet } from '../lib/set-fields';

type Props = {
  /** The sets over it, and the place of the open one. */
  readonly sets: readonly ListedSet[];
  readonly open: number;
  readonly onPress: () => void;
  /** Of the list of the sets. */
  readonly testID: string;
};

/** «+ Подход» under the list of the sets; inactive once there are as many as there may be. */
export const AddSetButton = ({ sets, open, onPress, testID }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const isReadOnly = useIsReadOnly();
  const { add, open: openSet } = useTheme().theme.layout.setList;
  if (isReadOnly) return null;
  const hasRoom = hasRoomForSet(sets);
  // The margin under the open set is part of the space over the button.
  const isLastOpen = open === sets.length - 1;
  return (
    <View
      style={{
        paddingTop: add.top - (isLastOpen ? openSet.vertical : 0),
        paddingBottom: hasRoom ? add.bottom : add.hintBottom,
      }}
    >
      <AddButton
        testID={PART_TEST_ID.add(testID)}
        place="card"
        label={t(MESSAGE_KEY.SetAdd)}
        accessibilityLabel={t(MESSAGE_KEY.SetAddLabel)}
        reason={
          hasRoom
            ? null
            : format({ key: MESSAGE_KEY.SetsLimit, params: { max: EXERCISE_SETS_MAX } })
        }
        onPress={onPress}
      />
    </View>
  );
};
