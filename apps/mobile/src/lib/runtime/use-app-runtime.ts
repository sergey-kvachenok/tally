import { useEffect } from 'react';

import { identifyUser } from '../errors/error-sink';
import { appSyncErrorReporter } from '../sync/report-sync-error';
import { reportRuntimeStart } from './report-runtime-start';
import { startRuntimeOnce } from './start-runtime';

/** Starts database, session, dispatch and sync once from the root layout. */
export const useAppRuntime = (): void => {
  useEffect(() => {
    void startRuntimeOnce().then((result) => {
      reportRuntimeStart(result, appSyncErrorReporter);
      if (result.ok) identifyUser(result.userId);
    });
  }, []);
};
