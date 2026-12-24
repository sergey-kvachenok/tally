import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { type ComponentRef, useCallback, useContext, useRef } from 'react';
import { View } from 'react-native';

import { AddButton, OneAtATimeContext, takeFocusedField, UiText, useReveal } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { openCard, useOpenedId } from '../hooks/workout-ui-store';
import { selectCardIds, selectOpenCardId, selectOpenSetId } from '../lib/read-workout';
import { WorkoutCard } from './workout-card';

type Props = { readonly workoutId: string; readonly onAdd: () => void };

/** The exercises of the workout, one of them open, and «+ Упражнение». */
export const WorkoutFeed = ({ workoutId, onAdd }: Props) => {
  const t = useMessages();
  const { gap, empty, add } = useTheme().theme.layout.workout;
  const oneAtATime = useContext(OneAtATimeContext);
  const openedId = useOpenedId();
  const ids = useAppStore((state) => selectCardIds(state, workoutId));
  const openId = useAppStore((state) => selectOpenCardId(state, workoutId, openedId));
  const openSetId = useAppStore((state) => selectOpenSetId(state, openId));
  const frame = useRef<ComponentRef<typeof View>>(null);
  useReveal(openSetId, frame);
  const open = useCallback(
    (id: string) => {
      oneAtATime(() => {
        if (takeFocusedField()) openCard(id);
      });
    },
    [oneAtATime],
  );
  return (
    <View style={{ gap }}>
      {ids.length > 0 ? null : (
        <View
          style={{
            paddingTop: empty.top,
            paddingHorizontal: empty.side,
            paddingBottom: empty.bottom,
          }}
        >
          <UiText testID={WORKOUT_TEST_ID.Empty} tone="textSecondary">
            {t(MESSAGE_KEY.WorkoutAddFirst)}
          </UiText>
        </View>
      )}
      {ids.map((id, place) => (
        <WorkoutCard
          key={id}
          id={id}
          place={place}
          isOpen={id === openId}
          onOpen={open}
          frame={frame}
        />
      ))}
      <View style={{ paddingTop: add.top, paddingBottom: add.bottom }}>
        <AddButton
          testID={WORKOUT_TEST_ID.Add}
          place="card"
          label={t(MESSAGE_KEY.WorkoutAdd)}
          accessibilityLabel={t(MESSAGE_KEY.WorkoutAddTitle)}
          onPress={() => {
            if (takeFocusedField()) onAdd();
          }}
        />
      </View>
    </View>
  );
};
