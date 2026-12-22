import { describe, expect, it } from 'vitest';

import { LOCALES } from '../model/constants';
import { MESSAGES } from './catalog';
import { formatMessage, placeholdersOf } from './format';
import { MESSAGE_KEY } from './keys';
import { CHANGES, WILL_BE_SENT } from './plural';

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
      const count = parseInt(text, 10);
      const params = {
        count,
        changes: { count, word: CHANGES },
        willBeSent: { count, word: WILL_BE_SENT },
      };
      expect(formatMessage(locale, { key: MESSAGE_KEY.SyncNotSent, params })).toContain(text);
    }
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
