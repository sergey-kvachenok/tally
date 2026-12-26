import { useCallback, useEffect, useState } from 'react';

import { ERROR_KIND } from '../errors/constants';
import { errorDetail } from '../errors/error-detail';
import { reportError } from '../errors/error-sink';
import {
  type AppRuntime,
  RUNTIME_READY,
  RUNTIME_STARTING,
  RUNTIME_STATUS,
  type RuntimeState,
} from './runtime-state';
import { retryRuntimeStart, type RuntimeResult, startRuntimeOnce } from './start-runtime';

/** A failed start is reported and shown: without a runtime every dispatch answers not_ready. */
const settle = (result: RuntimeResult): RuntimeState => {
  if (result.ok) return RUNTIME_READY;
  reportError(ERROR_KIND.Runtime, 'did not start', result.error);
  return { status: RUNTIME_STATUS.Failed, detail: errorDetail(result.error) };
};

/** Starts the database and dispatch once from the root layout; retry after a failure. */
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
