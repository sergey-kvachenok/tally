import { describe, expect, it } from 'vitest';

import { formatParam } from './format';
import { begunMessage, leavesWorkoutMessage, setsDoneMessage } from './workout-messages';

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

describe('what a deleted exercise takes from the running workout', () => {
  it.each([
    ['ru', 0, 'Уйдёт из идущей тренировки'],
    ['ru', 1, 'Уйдёт из идущей тренировки вместе с 1 сделанным подходом'],
    ['ru', 2, 'Уйдёт из идущей тренировки вместе с 2 сделанными подходами'],
    ['ru', 5, 'Уйдёт из идущей тренировки вместе с 5 сделанными подходами'],
    ['ru', 11, 'Уйдёт из идущей тренировки вместе с 11 сделанными подходами'],
    ['ru', 21, 'Уйдёт из идущей тренировки вместе с 21 сделанным подходом'],
    ['en', 0, 'It leaves the workout in progress'],
    ['en', 1, 'It leaves the workout in progress together with 1 done set'],
    ['en', 2, 'It leaves the workout in progress together with 2 done sets'],
    ['pl', 0, 'Zniknie z trwającego treningu'],
    ['pl', 1, 'Zniknie z trwającego treningu razem z 1 zrobioną serią'],
    ['pl', 2, 'Zniknie z trwającego treningu razem z 2 zrobionymi seriami'],
    ['pl', 5, 'Zniknie z trwającego treningu razem z 5 zrobionymi seriami'],
  ] as const)('%s: %i done', (locale, done, said) => {
    expect(formatParam(locale, leavesWorkoutMessage(done))).toBe(said);
  });
});
