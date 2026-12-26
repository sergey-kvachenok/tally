import { describe, expect, it } from 'vitest';

import { createToastStore, dismissToast, showToast, TOAST_KIND } from './toast-store';

const refusal = () => ({ kind: TOAST_KIND.Refusal, message: { key: 'toast.undoFailed' } }) as const;

describe('toast store', () => {
  it('replaces the current toast and dismisses only the one asked for', () => {
    const store = createToastStore();
    const [first, second] = [refusal(), refusal()];
    showToast(store, first);
    showToast(store, second);
    dismissToast(store, first);
    expect(store.getState().current).toBe(second);
    dismissToast(store, second);
    expect(store.getState().current).toBeNull();
  });
});
