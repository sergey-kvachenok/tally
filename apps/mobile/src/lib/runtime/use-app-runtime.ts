import { useEffect } from 'react';

import { consoleSyncErrorReporter } from '../sync/report-sync-error';
import { reportRuntimeStart } from './report-runtime-start';
import { startRuntimeOnce } from './start-runtime';

/** Starts database, session, dispatch and sync once from the root layout. */
export const useAppRuntime = (): void => {
  useEffect(() => {
    void startRuntimeOnce().then((result) => {
      reportRuntimeStart(result, consoleSyncErrorReporter);
    });
  }, []);
};
