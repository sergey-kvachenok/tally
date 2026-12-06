import { useEffect } from 'react';

import { startRuntimeOnce } from './start-runtime';

/** Starts database, session, dispatch and sync once from the root layout. */
export const useAppRuntime = (): void => {
  useEffect(() => {
    void startRuntimeOnce().then((result) => {
      // Loud degradation: without a runtime every dispatch answers not_ready.
      if (!result.ok) console.error(`Runtime did not start: ${result.detail}`);
    });
  }, []);
};
