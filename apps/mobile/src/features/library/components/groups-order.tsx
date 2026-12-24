import { isLiveGroup } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { useCallback, useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { Screen, SortableList, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useOnTab } from '@/lib/navigation/use-on-tab';
import { useSystemBack } from '@/lib/navigation/use-system-back';
import { useTheme } from '@/lib/theme/use-theme';

import { useGroupGestures } from '../hooks/use-group-gestures';
import { useGroups } from '../hooks/use-library';
import { useTileCells } from '../hooks/use-tile-cells';
import { OrderTile } from './order-tile';

type Props = {
  /** «Готово», and the system's back. Stable, as `onLeave`. */
  readonly onDone: () => void;
  /** Another tab. */
  readonly onLeave: () => void;
};

/** The mode «Порядок» of the main screen (requirements «4.1а»): the tiles are dragged, each drag is saved. */
export const GroupsOrder = ({ onDone, onLeave }: Props) => {
  const t = useMessages();
  const { screenHint } = useTheme().theme.layout;
  const { line, cell, around } = useTileCells();
  const { order } = useGroupGestures();
  const groups = useGroups();
  const shown = useMemo(
    () => new Map(groups.filter(isLiveGroup).map((group) => [group.key, group])),
    [groups],
  );
  const keys = useMemo(() => [...shown.keys()], [shown]);
  const renderItem = useCallback(
    (key: string, isLifted: boolean) => {
      const group = shown.get(key);
      return group === undefined ? null : <OrderTile group={group} isLifted={isLifted} />;
    },
    [shown],
  );
  useSystemBack(onDone);
  useOnTab(onLeave);
  return (
    <Screen
      testID={LIBRARY_TEST_ID.OrderScreen}
      title={t(MESSAGE_KEY.GroupsOrderTitle)}
      done={{ label: t(MESSAGE_KEY.Done), onPress: onDone }}
    >
      <View style={{ paddingHorizontal: screenHint.side, paddingBottom: screenHint.bottom }}>
        <UiText size="caption" tone="textSecondary">
          {t(MESSAGE_KEY.GroupsOrderHint)}
        </UiText>
      </View>
      <ScrollView contentContainerStyle={around}>
        <SortableList
          ids={keys}
          line={line}
          cell={cell}
          renderItem={renderItem}
          onReorder={order}
        />
      </ScrollView>
    </Screen>
  );
};
