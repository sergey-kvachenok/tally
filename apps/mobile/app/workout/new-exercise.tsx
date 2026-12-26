import { useLocalSearchParams } from 'expo-router';

import { NewWorkoutExercise } from '@/features/workout';

export default function NewWorkoutExerciseScreen() {
  const { workoutId, name } = useLocalSearchParams();
  return (
    <NewWorkoutExercise
      workoutId={typeof workoutId === 'string' ? workoutId : ''}
      name={typeof name === 'string' ? name : ''}
    />
  );
}
