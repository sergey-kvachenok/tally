import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, TAB, tabScreenTestId, WORKOUT_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { RefusedPlaque } from '@/components/refused-plaque';
import { ICON, OutlinedButton, Screen, useOneAtATime } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';
import { useAppStore } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';
import { useTheme } from '@/lib/theme/use-theme';

import { selectRunningWorkout } from '../lib/read-workout';
import { RunningCard } from './running-card';

const goToWorkout = (): void => {
  router.push(APP_ROUTES.workout());
};

/** «Сегодня» without a program (requirements 5.1): the running workout, or a way to begin an empty one. */
export const TodayScreen = () => {
  const t = useMessages();
  const { content, today } = useTheme().theme.layout;
  const workout = useAppStore(selectRunningWorkout);
  const gesture = useGesture();
  // A second fast tap would begin another workout, or open the same screen twice.
  const oneAtATime = useOneAtATime();
  const start = () => {
    const isStarted = gesture({
      kind: COMMAND_KIND.StartWorkout,
      source: COMMAND_SOURCE.Ui,
      payload: ({ newId, now }) => ({ id: newId(), startedAt: now }),
    });
    if (isStarted) goToWorkout();
  };
  return (
    <Screen testID={tabScreenTestId(TAB.Today)} title={t(TAB_TITLE[TAB.Today])}>
      <ScrollView contentContainerStyle={{ paddingBottom: content.bottom }}>
        <RefusedPlaque isFirstOnScreen />
        <View style={{ gap: today.gap, paddingTop: content.top, paddingHorizontal: content.side }}>
          {workout === undefined ? (
            <OutlinedButton
              testID={WORKOUT_TEST_ID.Start}
              icon={ICON.Plus}
              label={t(MESSAGE_KEY.WorkoutEmpty)}
              onPress={() => {
                oneAtATime(start);
              }}
            />
          ) : (
            <RunningCard
              startedAt={workout.startedAt}
              onPress={() => {
                oneAtATime(goToWorkout);
              }}
            />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
};
