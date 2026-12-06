import { MESSAGE_KEY } from '@tally/shared/i18n';
import { TAB } from '@tally/shared/model';
import { Tabs } from 'expo-router';

import { OfflineIndicator } from '@/components/offline-indicator';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

// Transparent header: screens keep their own titles; the header only carries the indicator.
const renderHeaderRight = () => <OfflineIndicator />;

export default function TabsLayout() {
  const t = useMessages();
  const { theme } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerTransparent: true,
        headerTitle: '',
        headerRight: renderHeaderRight,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.line },
        tabBarLabelStyle: { fontFamily: theme.fonts.medium, fontSize: theme.type.caption },
      }}
    >
      <Tabs.Screen name={TAB.Today} options={{ title: t(MESSAGE_KEY.TabToday) }} />
      <Tabs.Screen name={TAB.Program} options={{ title: t(MESSAGE_KEY.TabProgram) }} />
      <Tabs.Screen name={TAB.Library} options={{ title: t(MESSAGE_KEY.TabLibrary) }} />
      <Tabs.Screen name={TAB.Progress} options={{ title: t(MESSAGE_KEY.TabProgress) }} />
    </Tabs>
  );
}
