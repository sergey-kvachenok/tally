import { describe, expect, it } from 'vitest';

import { isOnlineState } from './network-state';

describe('isOnlineState', () => {
  it('is online only when connected and not known to be unreachable', () => {
    expect(isOnlineState({ isConnected: true, isInternetReachable: true })).toBe(true);
    expect(isOnlineState({ isConnected: true })).toBe(true);
    expect(isOnlineState({ isConnected: true, isInternetReachable: false })).toBe(false);
    expect(isOnlineState({ isConnected: false })).toBe(false);
    expect(isOnlineState({})).toBe(false);
  });
});
