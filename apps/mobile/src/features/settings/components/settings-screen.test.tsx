import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SYNC_TEST_ID } from '@tally/shared/model';
import { TEST_ID } from '@tally/shared/testing';

import { countOutbox } from '@/lib/db/outbox';
import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import { patchSync, projectInto } from '@/lib/store/store-writes';
import {
  createHarness,
  type Harness,
  openSettingsDb,
  settingsInput,
} from '@/lib/store/testing/harness';
import { toastStore } from '@/lib/store/toast-store';
import { mount, type Mounted } from '@/testing/render-harness';

import { SettingsScreen } from './settings-screen';

// The «Настройки» tab over the real dispatcher and database (requirements 8).

const example = vi.hoisted(() => ({ play: vi.fn() }));
vi.mock('../lib/play-signal-example', () => ({ playSignalExample: example.play }));

let m: Mounted;
let h: Harness;
const REST = 'setting-restTimerEnabled';
const HOLD_MS = 1_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  h = createHarness(openSettingsDb(), appStore);
  projectInto(appStore, createSqliteReadModel(h.db, TEST_ID.User));
  registerDispatcher(h.dispatch, h.gesture);
  m = mount(<SettingsScreen />);
});

afterEach(() => {
  m.unmount();
  registerDispatcher(null, (fn) => fn());
  appStore.setState(INITIAL_APP_STATE);
  toastStore.setState({ current: null });
  example.play.mockReset();
  vi.useRealTimers();
});

const byTestId = (id: string): HTMLElement => {
  const element = m.container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (element === null) throw new Error(`no ${id}`);
  return element;
};
const isShown = (id: string) => m.container.querySelector(`[data-testid="${id}"]`) !== null;
const send = (id: string, event: Event) => {
  act(() => {
    byTestId(id).dispatchEvent(event);
  });
};
const tap = (id: string) => {
  send(id, new MouseEvent('click', { bubbles: true }));
};
const touch = (id: string, type: 'touchstart' | 'touchend') => {
  const point = { identifier: 1, target: byTestId(id), pageX: 1, pageY: 1, force: 1 };
  const touches = type === 'touchstart' ? [point] : [];
  const event = new window.Event(type, { bubbles: true, cancelable: true });
  send(id, Object.assign(event, { touches, targetTouches: touches, changedTouches: [point] }));
};
/** What the phone does when the user goes to another app: no field loses its focus. */
const goToBackground = () => {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  act(() => {
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
  return () => {
    visibility.mockRestore();
    act(() => {
      document.dispatchEvent(new window.Event('visibilitychange'));
    });
  };
};
const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const startTyping = (id: string, text: string) => {
  const input = byTestId(id) as HTMLInputElement;
  act(() => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
};
const type = (id: string, text: string) => {
  startTyping(id, text);
  act(() => {
    byTestId(id).blur();
  });
};
const shownRest = () => (byTestId(`${REST}-rest-field`) as HTMLInputElement).value;
const settings = () => createSqliteReadModel(h.db, TEST_ID.User).getSettings(TEST_ID.User);
const commands = () => countOutbox(h.db).pending;
const message = () => toastStore.getState().current?.message.key;

describe('SettingsScreen', () => {
  it('shows every value folded, and one open row at a time', () => {
    expect(byTestId('setting-timerSignal').textContent).toBe('Сигнал таймераВибрация');
    tap('setting-timerSignal-toggle');
    expect(isShown('setting-timerSignal-sound')).toBe(true);
    tap('setting-weightUnit-toggle');
    expect(isShown('setting-timerSignal-sound')).toBe(false);
    expect(isShown('setting-weightUnit-lb')).toBe(true);
    tap('setting-weightUnit-toggle');
    expect(isShown('setting-weightUnit-lb')).toBe(false);
    expect(commands()).toBe(0);
  });

  it('applies a choice at once with one command and no message, and folds the row', () => {
    tap('setting-weightUnit-toggle');
    tap('setting-weightUnit-lb');
    expect(settings()?.weightUnit).toBe('lb');
    expect(commands()).toBe(1);
    expect(byTestId('setting-weightUnit').textContent).toBe('Единицы весаlb');
    expect(h.toasts.getState().current).toBeNull();
    expect(toastStore.getState().current).toBeNull();
  });

  it('switches the language of the open screen', () => {
    tap('setting-locale-toggle');
    tap('setting-locale-en');
    expect(byTestId('screen-settings').textContent).toContain('Timer signal');
  });

  it('changes nothing for a theme that is not ready, and says so', () => {
    const before = settings();
    tap('setting-theme-toggle');
    tap('setting-theme-clay');
    expect(settings()).toEqual(before);
    expect(commands()).toBe(0);
    expect(message()).toBe('toast.themeLater');
    expect(isShown('setting-theme-clay')).toBe(true);
  });

  it('plays the chosen signal once, also when it is chosen again without a command', () => {
    tap('setting-timerSignal-toggle');
    tap('setting-timerSignal-sound');
    expect(example.play.mock.calls).toEqual([['sound']]);
    tap('setting-timerSignal-toggle');
    tap('setting-timerSignal-sound');
    expect(example.play.mock.calls).toEqual([['sound'], ['sound']]);
    expect(commands()).toBe(1);
  });

  it('sends one command for a held «+», on release', () => {
    tap(`${REST}-toggle`);
    touch(`${REST}-rest-more`, 'touchstart');
    pass(HOLD_MS);
    // Six steps of 15 s in the second: the press and five ever faster repeats.
    expect(shownRest()).toBe('3:00');
    expect(commands()).toBe(0);
    touch(`${REST}-rest-more`, 'touchend');
    pass(1_000);
    expect(commands()).toBe(1);
    expect(settings()?.defaultRestSec).toBe(180);
    expect(shownRest()).toBe('3:00');
  });

  it('keeps a rest still being typed when the app goes to the background and is ended there', () => {
    tap(`${REST}-toggle`);
    startTyping(`${REST}-rest-field`, '2:05');
    const comeBack = goToBackground();
    // The next start of the app reads this database.
    expect(settings()?.defaultRestSec).toBe(125);
    expect(commands()).toBe(1);
    comeBack();
    act(() => {
      byTestId(`${REST}-rest-field`).blur();
    });
    expect(commands()).toBe(1);
  });

  it('keeps the number a held «+» has reached and stops there when the app goes away', () => {
    tap(`${REST}-toggle`);
    touch(`${REST}-rest-more`, 'touchstart');
    pass(100);
    const comeBack = goToBackground();
    expect(settings()?.defaultRestSec).toBe(105);
    pass(5_000);
    comeBack();
    touch(`${REST}-rest-more`, 'touchend');
    pass(1_000);
    expect(settings()?.defaultRestSec).toBe(105);
    expect(commands()).toBe(1);
  });

  it('takes a rest typed on the number keyboard with one command, shown with a colon', () => {
    tap(`${REST}-toggle`);
    expect(byTestId(`${REST}-rest-field`).getAttribute('inputmode')).toBe('decimal');
    type(`${REST}-rest-field`, '2.00');
    expect(shownRest()).toBe('2:00');
    expect(settings()?.defaultRestSec).toBe(120);
    expect(commands()).toBe(1);
  });

  // Requirements 4.6: a rest is 0:00 or at least 0:05; an emptied default rest stays as it was.
  it.each([
    ['0:03', 'toast.tooSmall'],
    ['', 'toast.wrongTime'],
    ['x', 'toast.wrongTime'],
  ])('refuses «%s» as the default rest, says why and keeps the previous one', (text, why) => {
    tap(`${REST}-toggle`);
    type(`${REST}-rest-field`, text);
    expect(message()).toBe(why);
    expect(shownRest()).toBe('1:30');
    expect(settings()?.defaultRestSec).toBe(90);
    expect(commands()).toBe(0);
  });

  it('hides the rest while the timer is off and keeps its value', () => {
    tap(`${REST}-toggle`);
    tap(`${REST}-off`);
    expect(byTestId(REST).textContent).toBe('Таймер отдыхаВыкл');
    tap(`${REST}-toggle`);
    expect(isShown(`${REST}-rest`)).toBe(false);
    expect(settings()).toMatchObject({ restTimerEnabled: false, defaultRestSec: 90 });
  });
});

// Requirements 8 «Аккаунт»: the line under the text of the section.
describe('the changes that could not be sent', () => {
  const change = (defaultRestSec: number) => {
    act(() => {
      h.dispatch(settingsInput({ defaultRestSec }));
    });
  };

  const failToSend = () => {
    act(() => {
      patchSync(appStore, { isStalled: true });
    });
  };

  it('shows how many wait once a sending failed, and opening the screen again adds none', () => {
    change(60);
    expect(isShown(SYNC_TEST_ID.Unsent)).toBe(false);
    failToSend();
    expect(byTestId(SYNC_TEST_ID.Unsent).textContent).toBe(
      'Не отправлено: 1 изменение — отправится, когда будет сеть',
    );
    change(75);
    change(105);
    const shown = 'Не отправлено: 3 изменения — отправятся, когда будет сеть';
    expect(byTestId(SYNC_TEST_ID.Unsent).textContent).toBe(shown);
    m.unmount();
    m = mount(<SettingsScreen />);
    expect(byTestId(SYNC_TEST_ID.Unsent).textContent).toBe(shown);
    expect(commands()).toBe(3);
  });

  it('is gone once they are sent, and does not count a refused one', () => {
    change(60);
    failToSend();
    expect(isShown(SYNC_TEST_ID.Unsent)).toBe(true);
    act(() => {
      patchSync(appStore, { pending: 0, refused: 1 });
    });
    expect(isShown(SYNC_TEST_ID.Unsent)).toBe(false);
  });

  it('wait for the decision about a refused change, or for what keeps the server away', () => {
    act(() => {
      patchSync(appStore, { pending: 2, refused: 1, isStalled: true });
    });
    const wait = 'Не отправлено: 2 изменения — отправятся, когда';
    expect(byTestId(SYNC_TEST_ID.Unsent).textContent).toBe(
      `${wait} решите, что делать с непринятым изменением`,
    );
    expect(isShown(SYNC_TEST_ID.Refused)).toBe(true);
    act(() => {
      patchSync(appStore, { isSessionLost: true });
    });
    expect(byTestId(SYNC_TEST_ID.Unsent).textContent).toBe(`${wait} войдёте снова`);
    act(() => {
      patchSync(appStore, { isOnline: false });
    });
    expect(byTestId(SYNC_TEST_ID.Unsent).textContent).toBe(`${wait} будет сеть`);
  });

  it('re-renders without the settings rows when the queue changes', () => {
    expect(m.renders.get('ChoiceSetting')).toBeGreaterThan(0);
    m.reset();
    act(() => {
      patchSync(appStore, { pending: 2, isStalled: true });
    });
    expect(Object.fromEntries(m.renders)).toEqual({ UnsentLine: 1 });
  });
});
