import { describe, expect, it } from 'vitest';

import { formatParam } from './format';
import { begunMessage, setsDoneMessage } from './workout-messages';

describe('how many sets are done', () => {
  it.each([
    ['ru', 1, 5, 'сделан 1 из 5 подходов'],
    ['ru', 2, 5, 'сделано 2 из 5 подходов'],
    ['ru', 0, 1, 'сделано 0 из 1 подхода'],
    ['ru', 5, 21, 'сделано 5 из 21 подхода'],
    ['ru', 21, 22, 'сделан 21 из 22 подходов'],
    ['en', 1, 5, '1 of 5 sets done'],
    ['en', 0, 1, '0 of 1 set done'],
    ['pl', 1, 5, 'zrobiona 1 z 5 serii'],
    ['pl', 3, 5, 'zrobione 3 z 5 serii'],
    ['pl', 5, 5, 'zrobionych 5 z 5 serii'],
  ] as const)('%s: %i of %i', (locale, done, count, said) => {
    expect(formatParam(locale, setsDoneMessage({ done, count }))).toBe(said);
  });

  it('the reminder names the exercise', () => {
    expect(formatParam('ru', begunMessage('Становая тяга', { done: 1, count: 3 }))).toBe(
      'Становая тяга · сделан 1 из 3 подходов.',
    );
  });
});
