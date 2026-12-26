import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, TAB, WORKOUT_TEST_ID } from '@tally/shared/model';
import { useCallback, useState } from 'react';

import { FormScroll, OneAtATimeContext, Screen, useOneAtATime } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useBackTo } from '@/lib/navigation/use-back-to';
import { useGuardOnReturn } from '@/lib/navigation/use-guard-on-return';
import { selectRunningWorkout } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { AddExerciseSheet } from './add-exercise-sheet';
import { WorkoutClock } from './workout-clock';
import { WorkoutEnd } from './workout-end';
import { WorkoutFeed } from './workout-feed';
import { WorkoutOver } from './workout-over';

const TODAY = APP_ROUTES.tab(TAB.Today);

/** The running workout over the whole screen (requirements 5.2); «Сегодня» once there is none. */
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
  if (workout === null) return <WorkoutOver onLeave={goBack} />;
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
          <WorkoutEnd workoutId={workout.id} />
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
