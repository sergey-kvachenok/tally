import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FailureScreen } from '@/components/failure-screen';
import { APP_ERROR_KIND } from '@/lib/errors/constants';
import { reportError } from '@/lib/errors/error-sink';
import { ThemeProvider } from '@/lib/theme/theme-provider';

export const ERROR_SCREEN_TEST_ID = 'error-screen';

/**
 * expo-router's ErrorBoundary of the root layout: a render that threw is reported (kind
 * render) and replaced by "Something went wrong" with "Try again". It stands in for the whole
 * layout, so it brings its own safe area and theme.
 */
export const AppErrorBoundary = ({ error, retry }: ErrorBoundaryProps) => {
  useEffect(() => {
    reportError(APP_ERROR_KIND.Render, error.message, error);
  }, [error]);
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <FailureScreen
          titleKey={MESSAGE_KEY.ErrorSomethingWrong}
          onRetry={() => {
            void retry();
          }}
          testID={ERROR_SCREEN_TEST_ID}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  );
};
