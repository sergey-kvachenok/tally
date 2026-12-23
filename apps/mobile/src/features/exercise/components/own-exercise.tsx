import { APP_ROUTES, TAB } from '@tally/shared/model';
import { Redirect } from 'expo-router';
import { useState } from 'react';

import { useRenderProbe } from '@/lib/perf/render-probe';
import { newUuid } from '@/lib/store/new-uuid';
import { selectOwnExercises, selectSettings } from '@/lib/store/selectors';
import { readAppState } from '@/lib/store/use-app-store';

import { openStored } from '../lib/exercise-draft';
import { ExerciseForm } from './exercise-form';

/** The form of the user's own exercise, as it was stored when the form was opened. */
export const OwnExercise = ({ id }: { readonly id: string }) => {
  useRenderProbe('OwnExercise');
  const [opened] = useState(() => {
    const settings = readAppState(selectSettings);
    const exercise = readAppState((state) => selectOwnExercises(state)[id]);
    if (settings === null || exercise === undefined) return null;
    const stored = readAppState(({ exerciseSets, exerciseSetIds }) =>
      (exerciseSetIds[id] ?? []).flatMap((setId) => exerciseSets[setId] ?? []),
    );
    return openStored(exercise, stored, settings, newUuid);
  });
  if (opened === null) return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <ExerciseForm opened={opened} />;
};
