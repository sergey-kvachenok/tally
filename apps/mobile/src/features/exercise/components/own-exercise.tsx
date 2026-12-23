import { APP_ROUTES, TAB } from '@tally/shared/model';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

import { APP_ERROR_KIND } from '@/lib/errors/constants';
import { reportError } from '@/lib/errors/error-sink';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { selectOwnExercises, selectSettings } from '@/lib/store/selectors';
import { readAppState } from '@/lib/store/use-app-store';

import { type OpenedForm, openStored } from '../lib/exercise-draft';
import { ExerciseForm } from './exercise-form';

type Opening = { readonly form: OpenedForm | null; readonly isBroken: boolean };

const open = (id: string): Opening => {
  const settings = readAppState(selectSettings);
  const exercise = readAppState((state) => selectOwnExercises(state)[id]);
  if (settings === null || exercise === undefined) return { form: null, isBroken: false };
  const stored = readAppState(({ exerciseSets, exerciseSetIds }) =>
    (exerciseSetIds[id] ?? []).flatMap((setId) => exerciseSets[setId] ?? []),
  );
  // Every stored exercise has a set. A form without them would save a list of its own over them.
  if (stored.length === 0) return { form: null, isBroken: true };
  return { form: openStored(exercise, stored, settings), isBroken: false };
};

/**
 * The form of the user's own exercise, as it was stored when the form was opened; the library when
 * the exercise is not there, or not whole.
 */
export const OwnExercise = ({ id }: { readonly id: string }) => {
  useRenderProbe('OwnExercise');
  const [{ form, isBroken }] = useState(() => open(id));
  useEffect(() => {
    if (isBroken) reportError(APP_ERROR_KIND.IncompleteRows, 'an own exercise has no sets');
  }, [isBroken]);
  if (form === null) return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <ExerciseForm opened={form} />;
};
