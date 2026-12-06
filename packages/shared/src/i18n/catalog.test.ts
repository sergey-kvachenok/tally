import { describe, expect, it } from 'vitest';

import { LOCALES } from '../model/constants';
import { MESSAGES } from './catalog';
import { MESSAGE_KEY } from './keys';

describe('message catalog', () => {
  it('has a non-empty string for every key in every locale', () => {
    for (const locale of LOCALES) {
      for (const key of Object.values(MESSAGE_KEY)) {
        expect(MESSAGES[locale][key].trim().length, `${locale}:${key}`).toBeGreaterThan(0);
      }
    }
  });
});
