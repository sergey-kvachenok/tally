import { makeSettings } from '@tally/shared/testing';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_APP_STATE, type SyncStatus } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { patchSync } from '@/lib/store/store-writes';
import { registerSyncActions } from '@/lib/sync/sync-actions';
import { settle } from '@/lib/sync/testing/fakes';
import { mount, type Mounted } from '@/testing/render-harness';

import { SyncBanner } from './sync-banner';
import { SYNC_BANNER_TEST_ID } from './sync-banner-id';

// The banner shows what the store says about sync (locale ru in render tests): actions a
// rule refused with "Try again" and "Discard", a queue that keeps failing, a lost session
// with "Sign in again". Nothing else in the store re-renders it.

let m: Mounted;
const taps: string[] = [];

beforeEach(() => {
  appStore.setState(INITIAL_APP_STATE, true);
  taps.length = 0;
  registerSyncActions({
    retryUnsaved: () => taps.push('retry'),
    discardUnsaved: () => {
      taps.push('discard');
      return Promise.resolve();
    },
    signInAgain: () => {
      taps.push('sign-in');
      return Promise.resolve();
    },
  });
  m = mount(<SyncBanner />);
});

afterEach(() => {
  m.unmount();
  registerSyncActions(null);
});

const byTestId = (id: string): HTMLElement | null =>
  m.container.querySelector(`[data-testid="${id}"]`);

const sync = (patch: Partial<SyncStatus>) => {
  act(() => {
    patchSync(appStore, patch);
  });
};

/** A tap, then the action's promise settles (the buttons come back). */
const tap = async (name: string) => {
  await act(async () => {
    byTestId(`${SYNC_BANNER_TEST_ID}-${name}`)?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    await settle();
  });
};

describe('SyncBanner', () => {
  it('shows nothing while everything is saved', () => {
    expect(byTestId(SYNC_BANNER_TEST_ID)).toBeNull();
  });

  it('counts the not saved actions and offers "Try again" and "Discard"', async () => {
    sync({ refused: 3 });
    expect(byTestId(`${SYNC_BANNER_TEST_ID}-message`)?.textContent).toBe(
      'Не сохранено: 3 действия',
    );
    await tap('retry');
    await tap('discard');
    expect(taps).toEqual(['retry', 'discard']);
    sync({ refused: 5 });
    expect(byTestId(`${SYNC_BANNER_TEST_ID}-message`)?.textContent).toBe(
      'Не сохранено: 5 действий',
    );
  });

  it('says it keeps retrying, without buttons', () => {
    sync({ retrying: true });
    expect(byTestId(`${SYNC_BANNER_TEST_ID}-message`)?.textContent).toBe(
      'Сейчас не получается сохранить, пробуем снова',
    );
    expect(byTestId(`${SYNC_BANNER_TEST_ID}-retry`)).toBeNull();
  });

  it('a lost session comes first and offers "Sign in again"', async () => {
    sync({ refused: 1, retrying: true, signedOut: true });
    expect(byTestId(`${SYNC_BANNER_TEST_ID}-message`)?.textContent).toContain(
      'Данные в безопасности',
    );
    await tap('sign-in');
    expect(taps).toEqual(['sign-in']);
    expect(byTestId(`${SYNC_BANNER_TEST_ID}-discard`)).toBeNull();
  });

  it('disables its buttons while an action runs', async () => {
    let finish: () => void = () => undefined;
    registerSyncActions({
      retryUnsaved: () => taps.push('retry'),
      discardUnsaved: () => {
        taps.push('discard');
        return new Promise((resolve) => (finish = resolve));
      },
      signInAgain: () => Promise.resolve(),
    });
    sync({ refused: 2 });
    await tap('discard');
    await tap('retry');
    expect(taps).toEqual(['discard']);
    await act(async () => {
      finish();
      await settle();
    });
    await tap('retry');
    expect(taps).toEqual(['discard', 'retry']);
  });

  it('gives the buttons back after an action that fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    registerSyncActions({
      retryUnsaved: () => taps.push('retry'),
      discardUnsaved: () => Promise.reject(new Error('broken')),
      signInAgain: () => Promise.resolve(),
    });
    sync({ refused: 2 });
    await tap('discard');
    await tap('retry');
    expect(taps).toEqual(['retry']);
    vi.restoreAllMocks();
  });

  it('gives the buttons back after an action that throws at once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    registerSyncActions({
      retryUnsaved: () => {
        throw new Error('broken');
      },
      discardUnsaved: () => {
        taps.push('discard');
        return Promise.resolve();
      },
      signInAgain: () => Promise.resolve(),
    });
    sync({ refused: 2 });
    await tap('retry');
    await tap('discard');
    expect(taps).toEqual(['discard']);
    vi.restoreAllMocks();
  });

  it('is not re-rendered by a change elsewhere in the store', () => {
    sync({ refused: 1 });
    m.reset();
    sync({ online: true, pending: 4, lastPullAt: '2026-12-07T10:00:00.000Z' });
    act(() => {
      appStore.setState({ settings: makeSettings() });
    });
    expect(m.renders.get('SyncBanner')).toBeUndefined();
  });
});
