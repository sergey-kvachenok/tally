import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeSettings } from '@tally/shared/testing';

import { appStore } from '@/lib/store/app-store';
import { mount } from '@/testing/render-harness';

import { detectLocale, refreshLocale, useMessages } from './use-messages';

// Requirements 8 «Язык»: a first start takes the phone's language when it is one of the list,
// otherwise English; from then on the settings decide.

const phone = vi.hoisted(() => ({ language: 'de' }));
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: phone.language }] }));

afterEach(() => {
  phone.language = 'de';
  refreshLocale();
  appStore.setState({ settings: null });
});

const Title = () => <p>{useMessages()('tab.today')}</p>;

describe('the language of the interface', () => {
  it('is English on a phone whose language is not in the list', () => {
    expect(detectLocale()).toBe('en');
  });

  it('is the phone’s on a phone whose language is in the list', () => {
    phone.language = 'pl';
    refreshLocale();
    expect(detectLocale()).toBe('pl');
  });

  it('follows the settings, without a restart, once the phone has them', () => {
    const m = mount(<Title />);
    expect(m.container.textContent).toBe('Today');
    act(() => {
      appStore.setState({ settings: makeSettings({ locale: 'pl' }) });
    });
    expect(m.container.textContent).toBe('Dzisiaj');
    act(() => {
      appStore.setState({ settings: makeSettings({ locale: 'ru' }) });
    });
    expect(m.container.textContent).toBe('Сегодня');
    m.unmount();
  });
});
