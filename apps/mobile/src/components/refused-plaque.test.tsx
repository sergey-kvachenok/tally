import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SYNC_TEST_ID } from '@tally/shared/model';

import { registerRefusalActions } from '@/lib/runtime/refusal-registry';
import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { patchSync } from '@/lib/store/store-writes';
import { mount, type Mounted } from '@/testing/render-harness';

import { RefusedPlaque } from './refused-plaque';

// Requirements 8 «Сервер не принял изменение»: the plaque, on the tab «Сегодня» it begins; in
// «Аккаунт»: settings-screen.test.tsx. What the actions do: refusal-actions.test.ts.

let m: Mounted;
const actions = {
  onPassStarted: vi.fn(),
  retry: vi.fn(),
  discard: vi.fn(() => Promise.resolve()),
  stop: vi.fn(),
};

beforeEach(() => {
  registerRefusalActions(actions);
  m = mount(<RefusedPlaque isFirstOnScreen />);
});
afterEach(() => {
  m.unmount();
  registerRefusalActions(null);
  appStore.setState(INITIAL_APP_STATE);
  vi.clearAllMocks();
});

const byTestId = (id: string) => m.container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const show = (sync: Parameters<typeof patchSync>[1]) => {
  act(() => {
    patchSync(appStore, sync);
  });
};
const tapBoth = () => {
  for (const id of [SYNC_TEST_ID.RefusedRetry, SYNC_TEST_ID.RefusedDiscard]) {
    act(() => {
      byTestId(id)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }
};

describe('the plaque of a refused change', () => {
  it('is there only while there is one, and its buttons decide', () => {
    expect(byTestId(SYNC_TEST_ID.Refused)).toBeNull();
    show({ refused: 2 });
    expect(byTestId(SYNC_TEST_ID.Refused)?.textContent).toBe(
      'Не сохранено в аккаунте: 2 изменения. Сервер их не принял, на телефоне они есть.ПовторитьУбрать',
    );
    tapBoth();
    expect(actions.retry).toHaveBeenCalledTimes(1);
    expect(actions.discard).toHaveBeenCalledTimes(1);
    show({ refused: 0 });
    expect(byTestId(SYNC_TEST_ID.Refused)).toBeNull();
  });

  it.each([
    ['a network', { isOnline: false }, 'Нужна сеть, чтобы повторить или убрать'],
    ['a session', { isSessionLost: true }, 'Войдите снова, чтобы повторить или убрать'],
    [
      'both, the network first',
      { isOnline: false, isSessionLost: true },
      'Нужна сеть, чтобы повторить или убрать',
    ],
  ])('without %s both buttons are inactive and it says what is missing', (_, sync, reason) => {
    show({ refused: 1, ...sync });
    expect(byTestId(SYNC_TEST_ID.Refused)?.textContent).toContain(reason);
    for (const [id, label] of [
      [SYNC_TEST_ID.RefusedRetry, 'Повторить'],
      [SYNC_TEST_ID.RefusedDiscard, 'Убрать'],
    ] as const) {
      expect(byTestId(id)?.getAttribute('aria-disabled')).toBe('true');
      expect(byTestId(id)?.getAttribute('aria-label')).toBe(`${label}. ${reason}`);
    }
    tapBoth();
    expect(actions.retry).not.toHaveBeenCalled();
    expect(actions.discard).not.toHaveBeenCalled();
  });
});
