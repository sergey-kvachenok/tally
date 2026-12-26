import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, TAB, WORKOUT_TEST_ID } from '@tally/shared/model';
import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';

import { FormScroll, OneAtATimeContext, Screen, useOneAtATime } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useBackTo } from '@/lib/navigation/use-back-to';
import { selectRunningWorkout } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useGuardOnReturn } from '../hooks/use-guard-on-return';
import { AddExerciseSheet } from './add-exercise-sheet';
import { WorkoutClock } from './workout-clock';
import { WorkoutFeed } from './workout-feed';

const TODAY = APP_ROUTES.tab(TAB.Today);

/** The running workout over the whole screen (requirements 5.2); «Сегодня» when there is none. */
export const WorkoutScreen = () => {
  const t = useMessages();
  const { content } = useTheme().theme.layout;
  const goBack = useBackTo(TODAY);
  const workout = useAppStore(selectRunningWorkout);
  const oneAtATime = useOneAtATime();
  useGuardOnReturn(oneAtATime);
  const [isAdding, setAdding] = useState(false);
  const add = useCallback(() => {
    setAdding(true);
  }, []);
  if (workout === undefined) return <Redirect href={TODAY} />;
  return (
    <OneAtATimeContext value={oneAtATime}>
      <Screen
        testID={WORKOUT_TEST_ID.Screen}
        title={t(MESSAGE_KEY.WorkoutUntitled)}
        back={{ label: t(MESSAGE_KEY.Back), onPress: goBack }}
        aside={<WorkoutClock startedAt={workout.startedAt} place="header" />}
      >
        <FormScroll
          contentContainerStyle={{
            paddingTop: content.top,
            paddingHorizontal: content.side,
            paddingBottom: content.bottom,
          }}
        >
          <WorkoutFeed workoutId={workout.id} onAdd={add} />
        </FormScroll>
      </Screen>
      {isAdding ? (
        <AddExerciseSheet
          workoutId={workout.id}
          onClose={() => {
            setAdding(false);
          }}
        />
      ) : null}
    </OneAtATimeContext>
  );
};
