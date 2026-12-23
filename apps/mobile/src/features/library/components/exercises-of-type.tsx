import { useMemo } from 'react';

import { ofType, type TypeFilter } from '../lib/filter';
import type { LibraryExercise } from '../lib/library';
import { ExerciseList } from './exercise-list';

type Props = { readonly exercises: readonly LibraryExercise[]; readonly filter: TypeFilter };

/** The exercises of the chosen type in one list without a name: a group's, or cardio's. */
export const ExercisesOfType = ({ exercises, filter }: Props) => {
  const sections = useMemo(
    () => [
      { group: null, data: ofType(exercises, filter).map(({ id }) => ({ id, synonym: null })) },
    ],
    [exercises, filter],
  );
  return <ExerciseList sections={sections} />;
};
