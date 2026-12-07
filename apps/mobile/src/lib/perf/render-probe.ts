// Render counting for the render tests (state-model.md): components on the hot path call
// useRenderProbe(name); without a registered sink (the app) it does nothing but one check.

type Sink = (name: string) => void;

let sink: Sink | null = null;

/** Tests only: count renders by name until the returned function detaches the sink. */
export const attachRenderSink = (next: Sink): (() => void) => {
  sink = next;
  return () => {
    sink = null;
  };
};

/** Counts one render of `name` in render tests. Not a hook despite the name pattern. */
export const useRenderProbe = (name: string): void => {
  sink?.(name);
};
