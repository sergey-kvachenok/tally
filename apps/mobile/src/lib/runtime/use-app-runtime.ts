import { useCallback, useEffect, useState } from 'react';

import { DATABASE_REFUSAL, DatabaseRefused, type DatabaseRefusal } from '../db/database-refused';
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
import {
  retryRuntimeStart,
  type RuntimeResult,
  startRuntimeOnce,
  watchRuntimeLost,
} from './start-runtime';

/** What the report of a refused database says: of an error only the operation reaches Sentry. */
const REFUSED: Readonly<Record<DatabaseRefusal, string>> = {
  [DATABASE_REFUSAL.Newer]: 'the database is newer than the app',
  [DATABASE_REFUSAL.Damaged]: 'the database is damaged',
};

/** A failure is reported and shown: without a runtime every dispatch answers not_ready. */
const settle = (result: RuntimeResult): RuntimeState => {
  if (result.ok) return RUNTIME_READY;
  const { error } = result;
  const refusal = error instanceof DatabaseRefused ? error.reason : null;
  reportError(ERROR_KIND.Runtime, refusal === null ? 'did not start' : REFUSED[refusal], error);
  return { status: RUNTIME_STATUS.Failed, refusal, detail: errorDetail(error) };
};

/** Starts the database and dispatch once from the root layout and watches them; retry after a failure. */
export const useAppRuntime = (): AppRuntime => {
  const [state, setState] = useState<RuntimeState>(RUNTIME_STARTING);
  useEffect(() => {
    let mounted = true;
    watchRuntimeLost((failure) => {
      setState(settle(failure));
    });
    void startRuntimeOnce().then((result) => {
      const next = settle(result);
      if (mounted) setState(next);
    });
    return () => {
      mounted = false;
      watchRuntimeLost(null);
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
