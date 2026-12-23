import { APP_ROUTES, TAB } from '@tally/shared/model';
import { Redirect, useLocalSearchParams } from 'expo-router';

import { GroupScreen, isLibraryGroup } from '@/features/library';

export default function LibraryGroupScreen() {
  const { group } = useLocalSearchParams();
  if (!isLibraryGroup(group)) return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <GroupScreen group={group} />;
}
