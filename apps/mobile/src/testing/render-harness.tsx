import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { attachRenderSink } from '@/lib/perf/render-probe';
import { ThemeProvider } from '@/lib/theme/theme-provider';

// Tests only: mount a tree under the theme in jsdom, count renders by probe name, unmount.

export type Mounted = {
  readonly container: HTMLElement;
  /** Renders per probe name since the last reset. */
  readonly renders: Map<string, number>;
  readonly reset: () => void;
  readonly unmount: () => void;
};

export const mount = (tree: ReactNode): Mounted => {
  const renders = new Map<string, number>();
  const detach = attachRenderSink((name) => renders.set(name, (renders.get(name) ?? 0) + 1));
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = null;
  act(() => {
    root = createRoot(container);
    root.render(<ThemeProvider>{tree}</ThemeProvider>);
  });
  return {
    container,
    renders,
    reset: () => {
      renders.clear();
    },
    unmount: () => {
      act(() => root?.unmount());
      container.remove();
      detach();
    },
  };
};

/** Probe names rendered since the last reset, sorted (readable failures). */
export const rendered = (m: Mounted): readonly string[] => [...m.renders.keys()].sort();
