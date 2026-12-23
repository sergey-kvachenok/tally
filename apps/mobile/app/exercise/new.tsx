import { useLocalSearchParams } from 'expo-router';

import { NewExercise } from '@/features/exercise';
import { isMuscleGroup } from '@/features/library';

export default function NewExerciseScreen() {
  const { name, group } = useLocalSearchParams();
  return (
    <NewExercise
      name={typeof name === 'string' ? name : ''}
      muscleGroup={isMuscleGroup(group) ? group : null}
    />
  );
}
