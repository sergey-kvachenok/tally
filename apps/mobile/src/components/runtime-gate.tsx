import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { ReactNode } from 'react';

import { FailureScreen } from '@/components/failure-screen';
import { RUNTIME_FAILED_TEST_ID } from '@/components/failure-test-ids';
import { DATABASE_REFUSAL, type DatabaseRefusal } from '@/lib/db/database-refused';
import { useMessages } from '@/lib/i18n/use-messages';
import { RUNTIME_STATUS } from '@/lib/runtime/runtime-state';
import { useAppRuntime } from '@/lib/runtime/use-app-runtime';

/** What the user reads when the database is not opened (requirements 1 «Данные на телефоне не открываются»). */
const REFUSED_TEXT = {
  [DATABASE_REFUSAL.Newer]: {
    title: MESSAGE_KEY.ErrorNewerDatabase,
    detail: MESSAGE_KEY.ErrorNewerDatabaseDetail,
  },
  [DATABASE_REFUSAL.Damaged]: {
    title: MESSAGE_KEY.ErrorDamagedDatabase,
    detail: MESSAGE_KEY.ErrorDamagedDatabaseDetail,
  },
} as const satisfies Record<DatabaseRefusal, object>;

type Props = { readonly children: ReactNode };

/** Starts the runtime; when it cannot start or go on, the reason with "Try again" replaces the app. */
export const RuntimeGate = ({ children }: Props) => {
  const { state, retry } = useAppRuntime();
  const t = useMessages();
  if (state.status !== RUNTIME_STATUS.Failed) return children;
  const refused = state.refusal === null ? null : REFUSED_TEXT[state.refusal];
  return (
    <FailureScreen
      titleKey={refused?.title ?? MESSAGE_KEY.ErrorStartFailed}
      detail={refused === null ? state.detail : t(refused.detail)}
      onRetry={retry}
      testID={RUNTIME_FAILED_TEST_ID}
    />
  );
};
