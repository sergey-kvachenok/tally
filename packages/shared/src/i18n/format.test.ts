import { describe, expect, it } from 'vitest';

import { LOCALES } from '../model/constants';
import { MESSAGES } from './catalog';
import { formatMessage, placeholdersOf } from './format';
import { MESSAGE_KEY } from './keys';
import { CHANGES } from './plural';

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
    ['ru', ['1 изменение', '3 изменения', '5 изменений', '11 изменений', '12 изменений']],
    ['ru', ['21 изменение', '22 изменения', '25 изменений', '111 изменений', '1004 изменения']],
    ['pl', ['1 zmiana', '3 zmiany', '5 zmian', '11 zmian', '12 zmian']],
    ['pl', ['21 zmian', '22 zmiany', '25 zmian', '112 zmian', '1004 zmiany']],
    ['en', ['1 change', '2 changes', '11 changes', '21 changes']],
  ] as const)('writes a counted thing in the form of its number: %s', (locale, texts) => {
    for (const text of texts) {
      const changes = { count: parseInt(text, 10), noun: CHANGES };
      const message = formatMessage(locale, { key: MESSAGE_KEY.SyncNotSent, params: { changes } });
      expect(message).toContain(`: ${text} — `);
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
