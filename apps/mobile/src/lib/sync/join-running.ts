/** One run at a time: a call while a run is in flight joins it instead of starting another. */
export const joinRunning = <T>(start: () => Promise<T>): (() => Promise<T>) => {
  let running: Promise<T> | null = null;
  return () => {
    running ??= start().finally(() => {
      running = null;
    });
    return running;
  };
};
