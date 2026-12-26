import { describe, expect, it } from 'vitest';

import { formatParam } from './format';
import {
  begunMessage,
  exerciseHistoryMessage,
  finishDoneMessage,
  finishLeftMessage,
  lastTimeMessage,
  leavesWorkoutMessage,
  setsDoneMessage,
} from './workout-messages';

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

describe('the history of an exercise', () => {
  it.each([
    ['ru', 1, 'История и прогресс · 1 тренировка'],
    ['ru', 3, 'История и прогресс · 3 тренировки'],
    ['ru', 11, 'История и прогресс · 11 тренировок'],
    ['ru', 0, 'История и прогресс'],
    ['ru', null, 'История и прогресс'],
    ['en', 1, 'History and progress · 1 workout'],
    ['en', 3, 'History and progress · 3 workouts'],
    ['pl', 1, 'Historia i postępy · 1 trening'],
    ['pl', 3, 'Historia i postępy · 3 treningi'],
    ['pl', 11, 'Historia i postępy · 11 treningów'],
  ] as const)('%s: %s workouts', (locale, workouts, said) => {
    expect(formatParam(locale, exerciseHistoryMessage(workouts))).toBe(said);
  });
});

describe('the last time of an exercise', () => {
  it.each([
    ['ru', '2026-12-01', '2026-12-26', 'Прошлый раз, 1 дек: 100×5'],
    ['ru', '2025-11-05', '2026-01-02', 'Прошлый раз, 5 ноя 2025: 100×5'],
    ['ru', '2026-05-31', '2026-06-01', 'Прошлый раз, 31 мая: 100×5'],
    ['en', '2026-12-01', '2026-12-26', 'Last time, Dec 1: 100×5'],
    ['en', '2025-11-05', '2026-01-02', 'Last time, Nov 5, 2025: 100×5'],
    ['pl', '2026-10-09', '2026-12-26', 'Ostatnio, 9 paź: 100×5'],
    ['pl', '2025-11-05', '2026-01-02', 'Ostatnio, 5 lis 2025: 100×5'],
  ] as const)('%s: %s, today %s', (locale, day, today, said) => {
    expect(formatParam(locale, lastTimeMessage(day, today, '100×5'))).toBe(said);
  });
});

describe('what is said of a workout that is finished', () => {
  it.each([
    ['ru', 4, 17, 'Сделано 4 из 17 подходов', '13 не сделаны'],
    ['ru', 1, 2, 'Сделано 1 из 2 подходов', '1 не сделан'],
    ['ru', 1, 22, 'Сделано 1 из 22 подходов', '21 не сделан'],
    ['ru', 19, 21, 'Сделано 19 из 21 подхода', '2 не сделаны'],
    ['ru', 1, 1, 'Сделано 1 из 1 подхода', null],
    ['en', 4, 17, '4 of 17 sets done', '13 not done'],
    ['en', 1, 1, '1 of 1 set done', null],
    ['pl', 4, 17, 'Zrobiono 4 z 17 serii', '13 niezrobionych'],
    ['pl', 3, 5, 'Zrobiono 3 z 5 serii', '2 niezrobione'],
    ['pl', 4, 5, 'Zrobiono 4 z 5 serii', '1 niezrobiona'],
    ['pl', 5, 5, 'Zrobiono 5 z 5 serii', null],
  ] as const)('%s: %i of %i', (locale, done, count, said, leftSaid) => {
    expect(formatParam(locale, finishDoneMessage({ done, count }))).toBe(said);
    const left = finishLeftMessage({ done, count });
    expect(left && formatParam(locale, left)).toBe(leftSaid);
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
