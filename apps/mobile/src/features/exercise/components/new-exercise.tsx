import type { MuscleGroup } from '@tally/shared/model';
import { useState } from 'react';

import { newUuid } from '@/lib/store/new-uuid';
import { selectSettings } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';

import { openNew } from '../lib/exercise-draft';
import { ExerciseForm } from './exercise-form';

type Props = { readonly name: string; readonly muscleGroup: MuscleGroup | null };

/** The form of a new exercise with a name and a group to begin with. */
export const NewExercise = ({ name, muscleGroup }: Props) => {
  const settings = useAppStore(selectSettings);
  const [opened] = useState(() =>
    settings === null ? null : openNew({ name, muscleGroup, defaults: settings, newId: newUuid }),
  );
  return opened === null ? null : <ExerciseForm opened={opened} />;
};
