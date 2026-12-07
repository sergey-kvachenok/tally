import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RuntimeGate } from '@/components/runtime-gate';
import { SyncBanner } from '@/components/sync-banner';
import { ToastHost } from '@/components/toast-host';
import { getSentryDsn } from '@/config/env';
import { screenNameOf } from '@/lib/analytics/screen-name';
import { useScreenEvents } from '@/lib/analytics/use-screen-events';
import { startErrorReporting, wrapRoot } from '@/lib/errors/error-reporting';
import { ThemeProvider } from '@/lib/theme/theme-provider';

export { AppErrorBoundary as ErrorBoundary } from '@/components/app-error-boundary';

// Before the first render, so a failing start is reported too; off without a DSN.
startErrorReporting(getSentryDsn());

function RootLayout() {
  useScreenEvents(screenNameOf(usePathname()));
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <StatusBar style="auto" />
        <RuntimeGate>
          {/* The screens and their toast above the sync banner, which stays at the bottom. */}
          <View style={styles.screens}>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="workout/[id]" />
            </Stack>
            <ToastHost />
          </View>
          <SyncBanner />
        </RuntimeGate>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ screens: { flex: 1 } });

export default wrapRoot(RootLayout);
