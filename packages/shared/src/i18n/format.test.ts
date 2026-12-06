import { describe, expect, it } from 'vitest';

import { LOCALES } from '../model/constants';
import { MESSAGES } from './catalog';
import { formatMessage, placeholdersOf } from './format';
import { MESSAGE_KEY } from './keys';

describe('formatMessage', () => {
  it('fills parameters, formats numbers and translates nested messages', () => {
    const ref = {
      key: MESSAGE_KEY.ToastLogSetWeightReps,
      params: { setNo: 2, weight: 82.5, unit: { key: MESSAGE_KEY.UnitKg }, reps: 8 },
    };
    expect(formatMessage('ru', ref)).toBe('Подход 2 записан: 82,5 кг × 8');
    expect(formatMessage('en', ref)).toBe('Set 2 logged: 82.5 kg × 8');
  });

  it('leaves a missing parameter visible instead of guessing', () => {
    expect(formatMessage('en', { key: MESSAGE_KEY.ToastAddSet })).toBe('Set {setNo} added');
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
