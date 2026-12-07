import { useCallback, useEffect, useState } from 'react';

import { identifyUser } from '../errors/error-sink';
import { appSyncErrorReporter } from '../sync/report-sync-error';
import { reportRuntimeStart } from './report-runtime-start';
import {
  type AppRuntime,
  RUNTIME_READY,
  RUNTIME_STARTING,
  RUNTIME_STATUS,
  type RuntimeState,
} from './runtime-state';
import { retryRuntimeStart, type RuntimeResult, startRuntimeOnce } from './start-runtime';

/** A failed start is reported (kind runtime) and shown; a started one names the user. */
const settle = (result: RuntimeResult): RuntimeState => {
  reportRuntimeStart(result, appSyncErrorReporter);
  if (!result.ok) return { status: RUNTIME_STATUS.Failed, detail: result.detail };
  identifyUser(result.userId);
  return RUNTIME_READY;
};

/** Starts database, session, dispatch and sync once from the root layout; retry after a failure. */
export const useAppRuntime = (): AppRuntime => {
  const [state, setState] = useState<RuntimeState>(RUNTIME_STARTING);
  useEffect(() => {
    let mounted = true;
    void startRuntimeOnce().then((result) => {
      const next = settle(result);
      if (mounted) setState(next);
    });
    return () => {
      mounted = false;
    };
  }, []);
  const retry = useCallback(() => {
    setState(RUNTIME_STARTING);
    void retryRuntimeStart().then((result) => {
      setState(settle(result));
    });
  }, []);
  return { state, retry };
};
