import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { type ComponentRef, Fragment, useCallback, useContext, useRef } from 'react';
import { View } from 'react-native';

import { AddButton, OneAtATimeContext, takeFocusedField, UiText, useReveal } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { openOtherCard } from '../hooks/open-other-card';
import { useOpenPage } from '../hooks/use-open-page';
import { useOpenedId } from '../hooks/workout-ui-store';
import { selectCardIds, selectOpenCardId } from '../lib/read-workout';
import { WorkoutCard } from './workout-card';

type Props = { readonly workoutId: string; readonly onAdd: () => void };

/** The exercises of the workout, one of them open, and «+ Упражнение». */
export const WorkoutFeed = ({ workoutId, onAdd }: Props) => {
  const t = useMessages();
  const { colors, layout } = useTheme().theme;
  const { empty, add } = layout.workout;
  const oneAtATime = useContext(OneAtATimeContext);
  const openedId = useOpenedId();
  const ids = useAppStore((state) => selectCardIds(state, workoutId));
  const openId = useAppStore((state) => selectOpenCardId(state, workoutId, openedId));
  const { setId, isSpread } = useOpenPage(workoutId, openId);
  const frame = useRef<ComponentRef<typeof View>>(null);
  // Spreading the sets out moves the open one too.
  useReveal(setId === null ? null : `${setId} ${String(isSpread)}`, frame);
  const open = useCallback(
    (id: string) => {
      oneAtATime(() => {
        if (takeFocusedField()) openOtherCard(workoutId, id);
      });
    },
    [oneAtATime, workoutId],
  );
  return (
    <View>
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
        <Fragment key={id}>
          {/* Two closed ones that are neighbours have a line between them, and the open one is a card. */}
          {place === 0 || id === openId || ids[place - 1] === openId ? null : (
            <View style={{ height: layout.hairline, backgroundColor: colors.line }} />
          )}
          <WorkoutCard id={id} place={place} isOpen={id === openId} onOpen={open} frame={frame} />
        </Fragment>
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
