import { type ReactElement, useMemo } from 'react';

import { ofType, type TypeFilter } from '../lib/filter';
import type { LibraryExercise } from '../lib/library';
import { ExerciseList } from './exercise-list';
import type { RowKind } from './exercise-row';

type Props = {
  readonly exercises: readonly LibraryExercise[];
  readonly filter: TypeFilter;
  readonly rows?: RowKind;
  /** The head of the screen, where it scrolls with the exercises. */
  readonly head?: ReactElement | undefined;
};

/** The exercises of the chosen type in one list without a name: a group's, or cardio's. */
export const ExercisesOfType = ({ exercises, filter, rows = 'live', head }: Props) => {
  const sections = useMemo(
    () => [
      { group: null, data: ofType(exercises, filter).map(({ id }) => ({ id, synonym: null })) },
    ],
    [exercises, filter],
  );
  return <ExerciseList sections={sections} rows={rows} header={head} isHeaderOfScreen />;
};
