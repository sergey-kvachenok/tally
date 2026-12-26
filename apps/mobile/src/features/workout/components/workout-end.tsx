import { MESSAGE_KEY, type SetsProgress } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { useContext, useState } from 'react';
import { View } from 'react-native';

import {
  OneAtATimeContext,
  OutlinedButton,
  PrimaryButton,
  takeFocusedField,
} from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { readAppState, useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useWorkoutEnd } from '../hooks/use-workout-end';
import { readWorkoutProgress, selectCanFinish } from '../lib/read-workout';
import { FinishSheet } from './finish-sheet';

type Props = { readonly workoutId: string };

/** «Завершить тренировку» once a set is done, and until then «Отменить тренировку» (requirements 5.2). */
export const WorkoutEnd = ({ workoutId }: Props) => {
  const t = useMessages();
  const { end } = useTheme().theme.layout.workout;
  const { finish, cancel } = useWorkoutEnd(workoutId);
  const canFinish = useAppStore(selectCanFinish);
  const oneAtATime = useContext(OneAtATimeContext);
  /** What the open sheet says: how much was done at the tap. */
  const [asked, setAsked] = useState<SetsProgress | null>(null);
  return (
    <View style={{ paddingTop: end.top }}>
      {canFinish ? (
        <PrimaryButton
          testID={WORKOUT_TEST_ID.Finish}
          label={t(MESSAGE_KEY.WorkoutFinish)}
          onPress={() => {
            oneAtATime(() => {
              // The number being typed may be of a done set, and what is refused is there to correct.
              if (takeFocusedField()) setAsked(readAppState(readWorkoutProgress));
            });
          }}
        />
      ) : (
        <OutlinedButton
          testID={WORKOUT_TEST_ID.Cancel}
          label={t(MESSAGE_KEY.WorkoutCancel)}
          onPress={() => {
            oneAtATime(() => {
              if (takeFocusedField()) cancel();
            });
          }}
        />
      )}
      {asked === null ? null : (
        // Its «Завершить» comes under the finger that opened it: a second fast tap answers nothing.
        <FinishSheet
          progress={asked}
          onCancel={() => {
            oneAtATime(() => {
              setAsked(null);
            });
          }}
          onFinish={() => {
            oneAtATime(() => {
              setAsked(null);
              finish();
            });
          }}
        />
      )}
    </View>
  );
};
