import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE_REFUSAL, DatabaseRefused } from '@/lib/db/database-refused';
import type { LocalDb } from '@/lib/db/local-db';
import { openDatabase } from '@/lib/db/open-database';
import { memorySource, nodeDriver, openMigratedNodeDb } from '@/lib/db/testing/node-local-db';
import { dispatchCommand, registerDispatcher } from '@/lib/store/dispatcher-registry';
import { settingsInput } from '@/lib/store/testing/harness';
import { mount, type Mounted } from '@/testing/render-harness';

import { RUNTIME_FAILED_TEST_ID } from './failure-test-ids';
import { RuntimeGate } from './runtime-gate';

// A runtime whose local database migration throws never starts: instead of the app the user
// sees "Could not start" with the reason and "Try again" (locale ru in render tests). The app
// asks nothing of a network: it starts without one and takes changes.

const MIGRATION_ERROR = 'migration 1 failed: no such table: exercises';
const db = vi.hoisted(() => ({ open: vi.fn(), check: vi.fn() }));

vi.mock('@/lib/db/open-local-db', () => ({
  checkOpenLocalDb: db.check,
  openLocalDb: db.open,
}));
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

  it.each([
    [
      DATABASE_REFUSAL.Newer,
      'Нужна новая версия Tally',
      'Данные на телефоне записаны более новой версией. Обновите приложение, данные на месте.',
    ],
    [
      DATABASE_REFUSAL.Damaged,
      'Данные повреждены',
      'Tally не может их прочитать. Ничего не удалено и не изменено.',
    ],
  ])('says what is wrong with a database that is %s, and reports it', async (...c) => {
    const [reason, title, detail] = c;
    db.open.mockImplementation(() => {
      throw new DatabaseRefused(reason, 'why');
    });
    mountGate();
    await settle();
    // The runtime starts once per process: this start is the one of "Try again".
    tapRetry();
    await settle();
    expect(byTestId(RUNTIME_FAILED_TEST_ID)?.textContent).toContain(title);
    expect(byTestId(`${RUNTIME_FAILED_TEST_ID}-detail`)?.textContent).toBe(detail);
    expect(logged).toHaveBeenLastCalledWith(
      `[tally] runtime: the database is ${reason}: why: the database is ${reason}: why`,
    );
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

  it('replaces the app once its database is found broken, and takes no command until it opens', async () => {
    const opened: LocalDb[] = [];
    const closed: number[] = [];
    /** The connection that is found broken, by its number. */
    let broken = -1;
    db.open.mockImplementation((onDamaged: (refused: DatabaseRefused) => void) => {
      const raw = nodeDriver();
      const n = opened.length;
      const all: LocalDb['all'] = (sql, params) => {
        if (n === broken) throw Object.assign(new Error('x'), { errcode: 11 });
        return raw.all(sql, params);
      };
      const close = () => {
        closed.push(n);
        raw.close();
      };
      const connect = () => ({ ...raw, all, close });
      const next = openDatabase(memorySource(connect), onDamaged);
      opened.push(next);
      return next;
    });
    const night = settingsInput({ theme: 'night' });
    try {
      mountGate();
      await settle();
      tapRetry();
      await settle();
      expect(byTestId('app')).not.toBeNull();
      broken = 0;
      logged.mockReset();
      act(() => {
        expect(dispatchCommand(night).ok).toBe(false);
      });
      expect(byTestId(RUNTIME_FAILED_TEST_ID)?.textContent).toContain('Данные повреждены');
      expect(byTestId('app')).toBeNull();
      // One failure is one report.
      expect(logged).toHaveBeenCalledOnce();
      expect(dispatchCommand(night)).toMatchObject({ reason: 'not_ready' });
      // While it stays broken its connection is not closed, which would change its files.
      db.check.mockImplementationOnce(() => {
        throw new DatabaseRefused(DATABASE_REFUSAL.Damaged, 'why');
      });
      tapRetry();
      await settle();
      expect(byTestId(RUNTIME_FAILED_TEST_ID)?.textContent).toContain('Данные повреждены');
      expect([opened.length, closed]).toEqual([1, []]);
      tapRetry();
      await settle();
      expect(byTestId('app')).not.toBeNull();
      expect(dispatchCommand(night).ok).toBe(true);
      // The connection of the lost runtime was closed.
      expect(opened).toHaveLength(2);
      expect(closed).toEqual([0]);
      // Lost again, so that the next test starts one.
      broken = 1;
      act(() => {
        dispatchCommand(settingsInput({ theme: 'clay' }));
      });
      expect(byTestId('app')).toBeNull();
    } finally {
      registerDispatcher(null);
    }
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
      registerDispatcher(null);
      vi.unstubAllGlobals();
    }
  });
});
