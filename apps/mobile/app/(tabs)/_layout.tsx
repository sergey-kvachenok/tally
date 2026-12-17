import { TABS } from '@tally/shared/model';
import { Tabs } from 'expo-router';

import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';
import { useTheme } from '@/lib/theme/use-theme';

export default function TabsLayout() {
  const t = useMessages();
  const { theme } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.line },
        tabBarLabelStyle: { fontFamily: theme.fonts.medium, fontSize: theme.type.caption },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab} name={tab} options={{ title: t(TAB_TITLE[tab]) }} />
      ))}
    </Tabs>
  );
}
