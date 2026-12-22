import { describe, expect, it, vi } from 'vitest';

import { isAppActive, watchActivity } from './watch-activity';

const native = vi.hoisted(() => {
  const listeners = new Set<(state: string) => void>();
  return {
    listeners,
    AppState: {
      currentState: 'background',
      addEventListener: (_event: string, listener: (state: string) => void) => {
        listeners.add(listener);
        return { remove: () => listeners.delete(listener) };
      },
    },
  };
});
vi.mock('react-native', () => ({ AppState: native.AppState }));

const change = (state: string) => {
  native.AppState.currentState = state;
  for (const listener of native.listeners) listener(state);
};

describe('watchActivity', () => {
  it('tells of each return to the foreground and of leaving it once, until unsubscribed', () => {
    const seen: string[] = [];
    const stop = watchActivity({
      onForeground: () => seen.push(`foreground ${String(isAppActive())}`),
      onBackground: () => seen.push(`background ${String(isAppActive())}`),
    });
    // iOS goes through 'inactive' on the way out and back.
    for (const state of ['active', 'inactive', 'background', 'inactive', 'active']) change(state);
    expect(seen).toEqual(['foreground true', 'background false', 'foreground true']);
    stop();
    change('background');
    expect(seen).toHaveLength(3);
  });
});
