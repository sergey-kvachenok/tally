import { describe, expect, it } from 'vitest';

import { createToastStore, dismissToast, showToast, TOAST_KIND } from './toast-store';

const refusal = (id: string) =>
  ({ id, kind: TOAST_KIND.Refusal, message: { key: 'toast.commandRefused' } }) as const;

describe('toast store', () => {
  it('replaces the current toast and dismisses only the one asked for', () => {
    const store = createToastStore();
    showToast(store, refusal('a'));
    showToast(store, refusal('b'));
    dismissToast(store, 'a');
    expect(store.getState().current?.id).toBe('b');
    dismissToast(store, 'b');
    expect(store.getState().current).toBeNull();
  });
});
