import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useMemo } from 'react';

import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import {
  selectDraft,
  selectExerciseInfo,
  selectExercises,
  selectNotes,
  selectSetsByCard,
  selectWorkout,
} from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';

import { buildFeed, type FeedView } from '../lib/feed-view';

/** The feed of the active workout, rebuilt only when one of its store slices changes. */
export const useWorkoutFeed = (): FeedView | null => {
  const workout = useAppStore(selectWorkout);
  const exercises = useAppStore(selectExercises);
  const setsByCard = useAppStore(selectSetsByCard);
  const draft = useAppStore(selectDraft);
  const notes = useAppStore(selectNotes);
  const exerciseInfo = useAppStore(selectExerciseInfo);
  const t = useMessages();
  const untitled = t(MESSAGE_KEY.WorkoutTitle);
  return useMemo(
    () =>
      workout === null
        ? null
        : buildFeed(
            { workout, exercises, setsByCard, draft, notes, exerciseInfo },
            detectLocale(),
            untitled,
          ),
    [workout, exercises, setsByCard, draft, notes, exerciseInfo, untitled],
  );
};
