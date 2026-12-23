import { useLocalSearchParams } from 'expo-router';

import { StoredExercise } from '@/features/exercise';

export default function StoredExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // The form keeps what it was opened with: another exercise is another form.
  return <StoredExercise key={id} id={id} />;
}
