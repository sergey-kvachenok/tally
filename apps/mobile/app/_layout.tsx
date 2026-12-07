import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/toast-host';
import { getSentryDsn } from '@/config/env';
import { screenNameOf } from '@/lib/analytics/screen-name';
import { useScreenEvents } from '@/lib/analytics/use-screen-events';
import { startErrorReporting, wrapRoot } from '@/lib/errors/error-reporting';
import { useAppRuntime } from '@/lib/runtime/use-app-runtime';
import { ThemeProvider } from '@/lib/theme/theme-provider';

// Before the first render, so a failing start is reported too; off without a DSN.
startErrorReporting(getSentryDsn());

function RootLayout() {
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

export default wrapRoot(RootLayout);
