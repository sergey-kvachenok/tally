import { MESSAGE_KEY } from '@tally/shared/i18n';
import { View } from 'react-native';

import { BodyText, Screen, TitleText } from '@/components/ui';
import { WorkoutEntry } from '@/features/workout';
import { useMessages } from '@/lib/i18n/use-messages';

export default function TabTodayScreen() {
  const t = useMessages();
  return (
    <Screen testID="screen-today">
      <TitleText>{t(MESSAGE_KEY.TabToday)}</TitleText>
      <BodyText secondary>{t(MESSAGE_KEY.ScreenStub)}</BodyText>
      <View style={{ flex: 1 }} />
      <WorkoutEntry />
    </Screen>
  );
}
