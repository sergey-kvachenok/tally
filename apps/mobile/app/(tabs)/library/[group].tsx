import { APP_ROUTES, TAB } from '@tally/shared/model';
import { Redirect, useLocalSearchParams } from 'expo-router';

import { GroupScreen, isMuscleGroup } from '@/features/library';

export default function LibraryGroupScreen() {
  const { group } = useLocalSearchParams();
  if (!isMuscleGroup(group)) return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <GroupScreen group={group} />;
}
