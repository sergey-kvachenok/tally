import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/toast-host';
import { screenNameOf } from '@/lib/analytics/screen-name';
import { useScreenEvents } from '@/lib/analytics/use-screen-events';
import { useAppRuntime } from '@/lib/runtime/use-app-runtime';
import { ThemeProvider } from '@/lib/theme/theme-provider';

export default function RootLayout() {
  useAppRuntime();
  useScreenEvents(screenNameOf(usePathname()));
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="workout/[id]" />
        </Stack>
        <ToastHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
