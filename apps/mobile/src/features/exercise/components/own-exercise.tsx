import { APP_ROUTES, TAB } from '@tally/shared/model';
import { Redirect } from 'expo-router';
import { useState } from 'react';

import { newUuid } from '@/lib/store/new-uuid';
import {
  selectOwnExercises,
  selectOwnSetIds,
  selectOwnSets,
  selectSettings,
} from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';

import { openStored } from '../lib/exercise-draft';
import { ExerciseForm } from './exercise-form';

/** The form of the user's own exercise, as it was stored when the form was opened. */
export const OwnExercise = ({ id }: { readonly id: string }) => {
  const settings = useAppStore(selectSettings);
  const exercise = useAppStore((state) => selectOwnExercises(state)[id]);
  const setIds = useAppStore((state) => selectOwnSetIds(state)[id]);
  const sets = useAppStore(selectOwnSets);
  const [opened] = useState(() => {
    if (settings === null || exercise === undefined) return null;
    const stored = (setIds ?? []).flatMap((setId) => {
      const set = sets[setId];
      return set === undefined ? [] : [set];
    });
    return openStored(exercise, stored, settings, newUuid);
  });
  if (opened === null) return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <ExerciseForm opened={opened} />;
};
