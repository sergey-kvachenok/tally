import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TEST_ID } from '@tally/shared/testing';

import { countOutbox } from '@/lib/db/outbox';
import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import { projectInto } from '@/lib/store/store-writes';
import { createHarness, type Harness, openSettingsDb } from '@/lib/store/testing/harness';
import { toastStore } from '@/lib/store/toast-store';
import { mount, type Mounted } from '@/testing/render-harness';

import { SettingsScreen } from './settings-screen';

// The «Настройки» tab over the real dispatcher and database (requirements 8).

const example = vi.hoisted(() => ({ play: vi.fn() }));
vi.mock('../lib/play-signal-example', () => ({ playSignalExample: example.play }));

let m: Mounted;
let h: Harness;
const REST = 'setting-restTimerEnabled';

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
const press = (id: string) => {
  send(id, new MouseEvent('mousedown', { bubbles: true, buttons: 1 }));
};
const release = (id: string) => {
  send(id, new MouseEvent('mouseup', { bubbles: true }));
};
const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const type = (id: string, text: string) => {
  const input = byTestId(id) as HTMLInputElement;
  act(() => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  act(() => {
    input.blur();
  });
};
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
    press(`${REST}-rest-more`);
    pass(1_500);
    const shown = (byTestId(`${REST}-rest-field`) as HTMLInputElement).value;
    expect(commands()).toBe(0);
    release(`${REST}-rest-more`);
    pass(1_000);
    expect(commands()).toBe(1);
    // Several steps of 15 s from 1:30.
    const rest = settings()?.defaultRestSec ?? 0;
    expect(rest).toBeGreaterThan(105);
    expect((rest - 90) % 15).toBe(0);
    expect(shown).toBe(`${String(Math.floor(rest / 60))}:${String(rest % 60).padStart(2, '0')}`);
    expect(isShown(`${REST}-rest`)).toBe(true);
  });

  it('takes a typed rest with one command and refuses a wrong one with a message', () => {
    tap(`${REST}-toggle`);
    type(`${REST}-rest-field`, '2:00');
    expect(settings()?.defaultRestSec).toBe(120);
    type(`${REST}-rest-field`, '0:03');
    expect(message()).toBe('toast.tooSmall');
    type(`${REST}-rest-field`, 'x');
    expect(message()).toBe('toast.wrongTime');
    expect((byTestId(`${REST}-rest-field`) as HTMLInputElement).value).toBe('2:00');
    expect(settings()?.defaultRestSec).toBe(120);
    expect(commands()).toBe(1);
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
