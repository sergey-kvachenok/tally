import { describe, expect, it } from 'vitest';

import { LOCALES } from '../model/constants';
import { MESSAGES } from './catalog';
import { formatMessage, placeholdersOf } from './format';
import { MESSAGE_KEY } from './keys';

describe('formatMessage', () => {
  it('fills parameters, formats numbers and translates nested messages', () => {
    const ref = {
      key: MESSAGE_KEY.SyncNotSaved,
      params: { count: 3, actions: { key: MESSAGE_KEY.ActionsFew } },
    };
    expect(formatMessage('ru', ref)).toBe('Не сохранено: 3 действия');
    expect(formatMessage('en', ref)).toBe('3 actions not saved');
  });

  it('leaves a missing parameter visible instead of guessing', () => {
    expect(formatMessage('en', { key: MESSAGE_KEY.SyncNotSaved })).toBe(
      '{count} {actions} not saved',
    );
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
