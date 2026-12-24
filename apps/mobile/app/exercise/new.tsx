import { useLocalSearchParams } from 'expo-router';

import { NewExercise } from '@/features/exercise';

export default function NewExerciseScreen() {
  const { name, group } = useLocalSearchParams();
  return (
    <NewExercise
      name={typeof name === 'string' ? name : ''}
      group={typeof group === 'string' ? group : null}
    />
  );
}
