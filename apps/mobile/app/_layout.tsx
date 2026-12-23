import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RuntimeGate } from '@/components/runtime-gate';
import { ThemeStatusBar } from '@/components/theme-status-bar';
import { ToastHost } from '@/components/toast-host';
import { getSentryDsn } from '@/config/env';
import { startErrorReporting, wrapRoot } from '@/lib/errors/error-reporting';
import { ThemeProvider } from '@/lib/theme/theme-provider';

export { AppErrorBoundary as ErrorBoundary } from '@/components/app-error-boundary';

// Before the first render, so a failing start is reported too; off without a DSN.
startErrorReporting(getSentryDsn());

function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemeStatusBar />
        <RuntimeGate>
          <View style={styles.screens}>
            {/* The screens change at once, as in the prototype. */}
            <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
              <Stack.Screen name="(tabs)" />
            </Stack>
            <ToastHost />
          </View>
        </RuntimeGate>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ screens: { flex: 1 } });

export default wrapRoot(RootLayout);
