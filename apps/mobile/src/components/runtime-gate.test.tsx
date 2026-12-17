import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { RUNTIME_FAILED_TEST_ID, RuntimeGate } from './runtime-gate';

// A runtime whose local database migration throws never starts: instead of the app the user
// sees "Could not start" with the reason and "Try again" (locale ru in render tests).

const MIGRATION_ERROR = 'migration 1 failed: no such table: outbox';
const db = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock('@/lib/db/open-local-db', () => ({ openLocalDb: db.open }));
// Native modules the bootstrap imports; the start fails before any of them is used.
vi.mock('expo-crypto', () => ({ randomUUID: vi.fn() }));
vi.mock('expo-network', () => ({
  getNetworkStateAsync: vi.fn(),
  addNetworkStateListener: vi.fn(),
}));
vi.mock('expo-constants', () => ({ default: {} }));
vi.mock('@/lib/sync/supabase-client', () => ({ getSupabase: vi.fn() }));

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

describe('RuntimeGate', () => {
  it('shows "Could not start" with the reason when a migration fails, and reports it', async () => {
    m = mount(
      <RuntimeGate>
        <div data-testid="app" />
      </RuntimeGate>,
    );
    await settle();
    const screen = byTestId(RUNTIME_FAILED_TEST_ID);
    expect(screen?.textContent).toContain('Не удалось запустить');
    expect(byTestId(`${RUNTIME_FAILED_TEST_ID}-detail`)?.textContent).toBe(MIGRATION_ERROR);
    expect(byTestId('app')).toBeNull();
    expect(logged).toHaveBeenCalledWith(`[tally] runtime: did not start: ${MIGRATION_ERROR}`);
  });

  it('starts again on "Try again"', async () => {
    m = mount(
      <RuntimeGate>
        <div data-testid="app" />
      </RuntimeGate>,
    );
    await settle();
    const calls = db.open.mock.calls.length;
    act(() => {
      byTestId(`${RUNTIME_FAILED_TEST_ID}-retry`)?.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    await settle();
    expect(db.open.mock.calls.length).toBe(calls + 1);
    expect(byTestId(RUNTIME_FAILED_TEST_ID)).not.toBeNull();
  });
});
