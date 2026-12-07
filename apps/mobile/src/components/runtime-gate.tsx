import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { ReactNode } from 'react';

import { FailureScreen } from '@/components/failure-screen';
import { RUNTIME_STATUS } from '@/lib/runtime/runtime-state';
import { useAppRuntime } from '@/lib/runtime/use-app-runtime';

export const RUNTIME_FAILED_TEST_ID = 'runtime-failed';

type Props = { readonly children: ReactNode };

/** Starts the runtime; when it cannot start, "Could not start" with the reason replaces the app. */
export const RuntimeGate = ({ children }: Props) => {
  const { state, retry } = useAppRuntime();
  if (state.status !== RUNTIME_STATUS.Failed) return children;
  return (
    <FailureScreen
      titleKey={MESSAGE_KEY.ErrorStartFailed}
      detail={state.detail}
      onRetry={retry}
      testID={RUNTIME_FAILED_TEST_ID}
    />
  );
};
