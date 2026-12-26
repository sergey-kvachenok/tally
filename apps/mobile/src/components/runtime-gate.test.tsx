import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openMigratedNodeDb } from '@/lib/db/testing/node-local-db';
import { dispatchCommand, registerDispatcher } from '@/lib/store/dispatcher-registry';
import { settingsInput } from '@/lib/store/testing/harness';
import { mount, type Mounted } from '@/testing/render-harness';

import { RUNTIME_FAILED_TEST_ID, RuntimeGate } from './runtime-gate';

// A runtime whose local database migration throws never starts: instead of the app the user
// sees "Could not start" with the reason and "Try again" (locale ru in render tests). The app
// asks nothing of a network: it starts without one and takes changes.

const MIGRATION_ERROR = 'migration 1 failed: no such table: exercises';
const db = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock('@/lib/db/open-local-db', () => ({ openLocalDb: db.open }));
// Native modules the bootstrap imports.
vi.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID() }));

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

  it('asks nothing of a network to start and to take a change', async () => {
    const network = vi.fn(() => Promise.reject(new TypeError('no network')));
    vi.stubGlobal('fetch', network);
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
      vi.unstubAllGlobals();
    }
  });
});
