import { useLocalSearchParams } from 'expo-router';

import { OwnExercise } from '@/features/exercise';

export default function OwnExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // The form keeps what it was opened with: another exercise is another form.
  return <OwnExercise key={id} id={id} />;
}
