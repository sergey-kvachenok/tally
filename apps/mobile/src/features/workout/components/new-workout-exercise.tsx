import { APP_ROUTES } from '@tally/shared/model';
import { entersWorkout } from '@tally/shared/workout';
import { useMemo } from 'react';

import { type ExercisePlace, NewExercise } from '@/features/exercise';

import { useEnterWorkout } from '../hooks/use-enter-workout';

type Props = {
  readonly workoutId: string;
  /** What was typed in the search. */
  readonly name: string;
};

/** The form of a new exercise for the running workout: it goes to the library and there (requirements 5.5). */
export const NewWorkoutExercise = ({ workoutId, name }: Props) => {
  const { add, create } = useEnterWorkout(workoutId);
  const place = useMemo<ExercisePlace>(
    () => ({ path: APP_ROUTES.workout(), takes: entersWorkout, create, put: add }),
    [add, create],
  );
  return <NewExercise name={name} group={null} place={place} />;
};
