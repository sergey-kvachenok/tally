import type { NetworkState } from 'expo-network';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { settle } from '../sync/testing/manual-timers';
import { watchNetwork } from './watch-network';

const native = vi.hoisted(() => ({
  read: vi.fn<() => Promise<object>>(),
  listeners: new Set<(state: object) => void>(),
  reportError: vi.fn(),
}));
vi.mock('expo-network', () => ({
  getNetworkStateAsync: native.read,
  addNetworkStateListener: (listener: (state: object) => void) => {
    native.listeners.add(listener);
    return { remove: () => native.listeners.delete(listener) };
  },
}));
vi.mock('../errors/error-sink', () => ({ reportError: native.reportError }));

const AIRPLANE_MODE: NetworkState = { isConnected: false, isInternetReachable: false };
const WIFI: NetworkState = { isConnected: true, isInternetReachable: true };
const change = (state: NetworkState) => {
  for (const listener of native.listeners) listener(state);
};

beforeEach(() => {
  native.listeners.clear();
  native.read.mockReset().mockResolvedValue(WIFI);
});

describe('watchNetwork', () => {
  it('tells the state now, every change and what a refresh finds, until stopped', async () => {
    const seen: boolean[] = [];
    native.read.mockResolvedValueOnce(AIRPLANE_MODE);
    const watch = watchNetwork((isOnline) => seen.push(isOnline));
    await vi.waitFor(() => {
      expect(seen).toEqual([false]);
    });
    change(WIFI);
    change(AIRPLANE_MODE);
    watch.refresh();
    await vi.waitFor(() => {
      expect(seen).toEqual([false, true, false, true]);
    });
    watch.stop();
    change(AIRPLANE_MODE);
    expect(seen).toHaveLength(4);
  });

  it.each([
    [
      'a change',
      () => {
        change(AIRPLANE_MODE);
      },
      [false],
    ],
    [
      'another read',
      (watch: ReturnType<typeof watchNetwork>) => {
        native.read.mockResolvedValueOnce(AIRPLANE_MODE);
        watch.refresh();
      },
      [false],
    ],
    [
      'the stop',
      (watch: ReturnType<typeof watchNetwork>) => {
        watch.stop();
      },
      [],
    ],
  ])('a read that ends after %s says nothing', async (_, happen, told) => {
    let end: (state: NetworkState) => void = () => undefined;
    native.read.mockReturnValueOnce(
      new Promise((resolve) => {
        end = resolve;
      }),
    );
    const seen: boolean[] = [];
    happen(watchNetwork((isOnline) => seen.push(isOnline)));
    await vi.waitFor(() => {
      expect(seen).toEqual(told);
    });
    end(WIFI);
    await settle();
    expect(seen).toEqual(told);
  });

  it('counts a connection whose internet is not confirmed, and one of an unknown type', () => {
    const seen: boolean[] = [];
    watchNetwork((isOnline) => seen.push(isOnline));
    change({ isConnected: true, isInternetReachable: false });
    change({ isConnected: false, isInternetReachable: true });
    change({});
    expect(seen).toEqual([true, true, true]);
  });

  it('reports a failed reading and tells nothing', async () => {
    const onChange = vi.fn();
    native.read.mockRejectedValueOnce(new Error('no module'));
    watchNetwork(onChange);
    await vi.waitFor(() => {
      expect(native.reportError).toHaveBeenCalledTimes(1);
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
