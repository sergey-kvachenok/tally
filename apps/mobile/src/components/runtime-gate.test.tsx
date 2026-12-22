import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openMigratedNodeDb } from '@/lib/db/testing/node-local-db';
import { dispatchCommand, registerDispatcher } from '@/lib/store/dispatcher-registry';
import { settingsInput } from '@/lib/store/testing/harness';
import { memoryStorage, testServerClient } from '@/lib/sync/testing/controlled-server';
import { manualTimers } from '@/lib/sync/testing/manual-timers';
import { mount, type Mounted } from '@/testing/render-harness';

import { RUNTIME_FAILED_TEST_ID, RuntimeGate } from './runtime-gate';

// A runtime whose local database migration throws never starts: instead of the app the user
// sees "Could not start" with the reason and "Try again" (locale ru in render tests). The network
// is no such reason: without one the app starts and takes changes.

const MIGRATION_ERROR = 'migration 1 failed: no such table: outbox';
const db = vi.hoisted(() => ({ open: vi.fn() }));
const supabase = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/db/open-local-db', () => ({ openLocalDb: db.open }));
// Native modules the bootstrap imports.
vi.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID() }));
vi.mock('expo-constants', () => ({ default: {} }));
vi.mock('@/lib/sync/supabase-client', () => ({ getSupabase: supabase.get }));

const logged = vi.fn();
let m: Mounted;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(logged);
  db.open.mockImplementation(() => {
    throw new Error(MIGRATION_ERROR);
  });
});

afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
  logged.mockReset();
});

const byTestId = (id: string): HTMLElement | null =>
  m.container.querySelector(`[data-testid="${id}"]`);

const settle = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

const mountGate = () => {
  m = mount(
    <RuntimeGate>
      <div data-testid="app" />
    </RuntimeGate>,
  );
};

const tapRetry = () => {
  act(() => {
    byTestId(`${RUNTIME_FAILED_TEST_ID}-retry`)?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
  });
};

describe('RuntimeGate', () => {
  it('shows "Could not start" with the reason when a migration fails, and reports it', async () => {
    mountGate();
    await settle();
    const screen = byTestId(RUNTIME_FAILED_TEST_ID);
    expect(screen?.textContent).toContain('Не удалось запустить');
    expect(byTestId(`${RUNTIME_FAILED_TEST_ID}-detail`)?.textContent).toBe(MIGRATION_ERROR);
    expect(byTestId('app')).toBeNull();
    expect(logged).toHaveBeenCalledWith(`[tally] runtime: did not start: ${MIGRATION_ERROR}`);
  });

  it('starts again on "Try again"', async () => {
    mountGate();
    await settle();
    const calls = db.open.mock.calls.length;
    tapRetry();
    await settle();
    expect(db.open.mock.calls.length).toBe(calls + 1);
    expect(byTestId(RUNTIME_FAILED_TEST_ID)).not.toBeNull();
  });

  it('starts without a network, and a change made then is applied', async () => {
    // The sync the start wakes waits on a timer that never fires here.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const network = vi.fn(() => Promise.reject(new TypeError('no network')));
    supabase.get.mockReturnValue(testServerClient(memoryStorage(), network, manualTimers()));
    try {
      mountGate();
      await settle();
      db.open.mockImplementation(openMigratedNodeDb);
      // The runtime starts once per process: after the failed starts above, by "Try again".
      tapRetry();
      await settle();
      expect(byTestId('app')).not.toBeNull();
      expect(dispatchCommand(settingsInput({ theme: 'night' })).ok).toBe(true);
      expect(network).not.toHaveBeenCalled();
    } finally {
      registerDispatcher(null, (fn) => fn());
      vi.useRealTimers();
    }
  });
});
