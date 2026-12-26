import { useCallback, useEffect, useState } from 'react';

import { DatabaseRefused } from '../db/database-refused';
import { errorDetail } from '../errors/error-detail';
import {
  type AppRuntime,
  RUNTIME_READY,
  RUNTIME_STARTING,
  RUNTIME_STATUS,
  type RuntimeState,
} from './runtime-state';
import {
  retryRuntimeStart,
  type RuntimeResult,
  startRuntimeOnce,
  watchRuntimeLost,
} from './start-runtime';

/** A failure is shown: without a runtime every dispatch answers not_ready. */
const shownOf = (result: RuntimeResult): RuntimeState => {
  if (result.ok) return RUNTIME_READY;
  const { error } = result;
  const refusal = error instanceof DatabaseRefused ? error.reason : null;
  return { status: RUNTIME_STATUS.Failed, refusal, detail: errorDetail(error) };
};

/** Starts the database and dispatch once from the root layout and watches them; retry after a failure. */
export const useAppRuntime = (): AppRuntime => {
  const [state, setState] = useState<RuntimeState>(RUNTIME_STARTING);
  useEffect(() => {
    let mounted = true;
    watchRuntimeLost((failure) => {
      setState(shownOf(failure));
    });
    void startRuntimeOnce().then((result) => {
      if (mounted) setState(shownOf(result));
    });
    return () => {
      mounted = false;
      watchRuntimeLost(null);
    };
  }, []);
  const retry = useCallback(() => {
    setState(RUNTIME_STARTING);
    void retryRuntimeStart().then((result) => {
      setState(shownOf(result));
    });
  }, []);
  return { state, retry };
};
