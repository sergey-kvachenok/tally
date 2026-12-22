import { describe, expect, it } from 'vitest';

import { LOCALES } from '../model/constants';
import { MESSAGES } from './catalog';
import { formatMessage, placeholdersOf } from './format';
import { MESSAGE_KEY } from './keys';
import { discardedMessage, refusedMessage, unsentMessage } from './sync-messages';

describe('formatMessage', () => {
  it('fills parameters, formats numbers and translates nested messages', () => {
    const nested = {
      key: MESSAGE_KEY.ThemeLater,
      params: { theme: { key: MESSAGE_KEY.ThemeClay } },
    };
    expect(formatMessage('ru', nested)).toBe('Глина · позже');
    expect(formatMessage('en', nested)).toBe('Clay · later');
    const number = { key: MESSAGE_KEY.ToastTooSmall, params: { min: 2.5 } };
    expect(formatMessage('ru', number)).toBe('Не меньше 2,5');
  });

  it.each([
    ['ru', ['1 изменение — отправится', '3 изменения — отправятся', '5 изменений — отправятся']],
    ['ru', ['11 изменений — отправятся', '12 изменений — отправятся', '21 изменение — отправится']],
    ['ru', ['22 изменения — отправятся', '111 изменений — отправятся']],
    ['pl', ['1 zmiana — wyślemy', '3 zmiany — wyślemy', '5 zmian — wyślemy', '12 zmian — wyślemy']],
    ['pl', ['21 zmian — wyślemy', '22 zmiany — wyślemy', '112 zmian — wyślemy']],
    ['en', ['1 change — will be sent', '2 changes — will be sent', '21 changes — will be sent']],
  ] as const)('writes the words that agree with a number in its form: %s', (locale, texts) => {
    for (const text of texts) {
      expect(formatMessage(locale, unsentMessage(parseInt(text, 10), 'network'))).toContain(text);
    }
  });

  // The texts of requirements 8 «Аккаунт» and «Сервер не принял изменение».
  it('names what the waiting changes wait for', () => {
    const waiting = 'Не отправлено: 2 изменения — отправятся, когда';
    expect(formatMessage('ru', unsentMessage(2, 'network'))).toBe(`${waiting} будет сеть`);
    expect(formatMessage('ru', unsentMessage(2, 'session'))).toBe(`${waiting} войдёте снова`);
    expect(formatMessage('ru', unsentMessage(2, 'refusal'))).toBe(
      `${waiting} решите, что делать с непринятым изменением`,
    );
  });

  it.each([
    [1, '1 изменение. Сервер его не принял, на телефоне оно есть.'],
    [2, '2 изменения. Сервер их не принял, на телефоне они есть.'],
    [21, '21 изменение. Сервер их не принял, на телефоне они есть.'],
  ])('says of %s refused changes how many they are', (count, text) => {
    expect(formatMessage('ru', refusedMessage(count))).toBe(`Не сохранено в аккаунте: ${text}`);
  });

  it('says how many were discarded', () => {
    expect(formatMessage('ru', discardedMessage(1))).toBe('Убрано: 1 изменение');
    expect(formatMessage('pl', discardedMessage(5))).toBe('Odrzucono: 5 zmian');
  });

  it('leaves a missing parameter visible instead of guessing', () => {
    expect(formatMessage('en', { key: MESSAGE_KEY.ThemeLater })).toBe('{theme} · later');
  });

  it('every locale uses the same parameters for every key', () => {
    for (const key of Object.values(MESSAGE_KEY)) {
      const expected = [...placeholdersOf(MESSAGES.ru[key])].sort();
      for (const locale of LOCALES) {
        expect([...placeholdersOf(MESSAGES[locale][key])].sort(), `${locale}:${key}`).toEqual(
          expected,
        );
      }
    }
  });
});
