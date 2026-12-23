import type { MuscleGroup } from '@tally/shared/model';
import { useState } from 'react';

import { newUuid } from '@/lib/store/new-uuid';
import { selectSettings } from '@/lib/store/selectors';
import { readAppState } from '@/lib/store/use-app-store';

import { openNew } from '../lib/exercise-draft';
import { ExerciseForm } from './exercise-form';

type Props = { readonly name: string; readonly muscleGroup: MuscleGroup | null };

/** The form of a new exercise with a name and a group to begin with. */
export const NewExercise = ({ name, muscleGroup }: Props) => {
  const [opened] = useState(() => {
    const settings = readAppState(selectSettings);
    if (settings === null) return null;
    return openNew({ name, muscleGroup, defaults: settings, newId: newUuid });
  });
  return opened === null ? null : <ExerciseForm opened={opened} />;
};
