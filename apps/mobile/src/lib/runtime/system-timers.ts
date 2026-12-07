// Timers behind one injected shape (the sync scheduler, the request timeout, the telemetry
// buffer); tests pass manual ones. The device's own are the one place the app reads the
// global setTimeout outside components and hooks.

export type Timers = {
  readonly set: (run: () => void, ms: number) => unknown;
  readonly clear: (handle: unknown) => void;
};

export const SYSTEM_TIMERS: Timers = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};
