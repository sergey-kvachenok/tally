import type { Timers } from './sync-scheduler';

// The device's timers behind the injected `Timers` (scheduler, request timeout); tests pass
// manual ones. The one place sync reads the global setTimeout.

export const SYSTEM_TIMERS: Timers = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};
