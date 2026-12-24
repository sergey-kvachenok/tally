import { useLocalSearchParams } from 'expo-router';

import { GroupScreen } from '@/features/library';

export default function LibraryGroupScreen() {
  const { group } = useLocalSearchParams<{ group: string }>();
  return <GroupScreen groupKey={group} />;
}
