import {
  exerciseSettingsShape,
  setValuesShape,
  SET_TIME_MAX_SEC,
  WEIGHT_MAX,
  WEIGHT_STEP_MIN,
} from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { formatMinutesSeconds } from './minutes-seconds';
import { NUMBER_KIND } from './number-kind';
import { nextNumber, type NumberRules, readNumber } from './number-rules';
import { REST_RULES } from './rest-rules';

const WEIGHT: NumberRules = {
  kind: NUMBER_KIND.Decimal,
  step: 2.5,
  least: 0,
  most: WEIGHT_MAX,
  schema: setValuesShape.weight,
};
const ADDED: NumberRules = { ...WEIGHT, kind: NUMBER_KIND.Signed, least: -WEIGHT_MAX };
const REPS: NumberRules = {
  kind: NUMBER_KIND.Whole,
  step: 1,
  least: 1,
  most: 9_999,
  schema: setValuesShape.reps,
};
const TIME: NumberRules = {
  kind: NUMBER_KIND.Time,
  step: 5,
  least: 5,
  most: SET_TIME_MAX_SEC,
  schema: setValuesShape.timeSec,
};
const OWN_STEP: NumberRules = {
  ...WEIGHT,
  least: WEIGHT_STEP_MIN,
  schema: exerciseSettingsShape.ownWeightStep,
};

const read = (rules: NumberRules, text: string) => {
  const typed = readNumber(rules, text, 'ru');
  if (typed.ok) return typed.value;
  const { key, params = {} } = typed.message;
  const [bound] = Object.values(params);
  return typeof bound === 'string' ? `${key} ${bound}` : key;
};

describe('a rest', () => {
  it('is shown as min:sec', () => {
    expect([0, 5, 90, 600].map(formatMinutesSeconds)).toEqual(['0:00', '0:05', '1:30', '10:00']);
  });

  it('steps by 15 s, down to no rest and never to a rest that cannot be stored', () => {
    const steps = [
      [90, 1, 105],
      [90, -1, 75],
      [20, -1, 5],
      [17, -1, 0],
      [0, -1, 0],
      [0, 1, 15],
      [null, 1, 15],
    ] as const;
    for (const [from, direction, to] of steps)
      expect(nextNumber(REST_RULES, from, direction), String(from)).toBe(to);
  });

  it.each([
    ['2:05', 125],
    ['1.30', 90],
    ['1,30', 90],
    ['90', 90],
    ['0:00', 0],
    ['', null],
    ['0:03', 'toast.tooSmall 0:05'],
    ['0.03', 'toast.tooSmall 0:05'],
    ['1:75', 'toast.wrongTime'],
    ['1,5', 'toast.wrongTime'],
    ['abc', 'toast.wrongTime'],
    ['-15', 'toast.wrongTime'],
    ['99999999999', 'toast.wrongTime'],
  ])('typed «%s» is %s', (text, taken) => {
    expect(read(REST_RULES, text)).toBe(taken);
  });
});

// Requirements 4.6 «Ввод с клавиатуры», the bounds of 2.3.
describe('a number of a set', () => {
  it.each<[string, NumberRules, string, string | number | null]>([
    ['a weight', WEIGHT, '102,5', 102.5],
    ['a weight', WEIGHT, '102.5', 102.5],
    ['a weight', WEIGHT, '', null],
    ['a weight', WEIGHT, '0', 0],
    ['a weight', WEIGHT, '9999,99', 9999.99],
    ['a weight', WEIGHT, '10000', 'toast.tooLarge 9999,99'],
    ['a weight', WEIGHT, '-5', 'toast.wrongNumber'],
    ['a weight', WEIGHT, '1,234', 'toast.wrongNumber'],
    ['an added weight', ADDED, '+10', 10],
    ['an added weight', ADDED, '-20,5', -20.5],
    ['an added weight', ADDED, '−20', -20],
    ['an added weight', ADDED, '-10000', 'toast.tooSmall −9999,99'],
    ['an added weight', ADDED, '10000', 'toast.tooLarge +9999,99'],
    ['an added weight', ADDED, '+', 'toast.wrongAddedWeight'],
    ['repetitions', REPS, '8', 8],
    ['repetitions', REPS, '0', 'toast.tooSmall 1'],
    ['repetitions', REPS, '10000', 'toast.tooLarge 9999'],
    ['repetitions', REPS, '8,5', 'toast.wrongWhole'],
    ['a time', TIME, '1.30', 90],
    ['a time', TIME, '0:04', 'toast.tooSmall 0:05'],
    ['a time', TIME, '1440:01', 'toast.tooLarge 1440:00'],
    ['an own step', OWN_STEP, '7,5', 7.5],
    ['an own step', OWN_STEP, '0,001', 'toast.tooSmall 0,01'],
  ])('%s: %#', (_name, rules, text, taken) => {
    expect(read(rules, text)).toBe(taken);
  });

  it.each<[string, NumberRules, number | null, -1 | 1, number | null]>([
    ['a weight adds without a binary tail', { ...WEIGHT, step: 0.1 }, 0.2, 1, 0.3],
    ['an empty weight', WEIGHT, null, 1, 2.5],
    ['a weight stops at its least', WEIGHT, 1, -1, 0],
    ['a weight above the most does not change', WEIGHT, 9999, 1, 9999],
    ['an added weight goes below 0', ADDED, 0, -1, -2.5],
    ['empty repetitions', REPS, null, -1, 1],
    ['an empty time', TIME, null, 1, 5],
  ])('%s', (_name, rules, from, direction, to) => {
    expect(nextNumber(rules, from, direction)).toBe(to);
  });

  it('is written as the language does, an added weight with its sign', () => {
    expect(NUMBER_KIND.Decimal.format('en', 102.5)).toBe('102.5');
    expect([10, -2.5, 0].map((value) => NUMBER_KIND.Signed.format('ru', value))).toEqual([
      '+10',
      '−2,5',
      '0',
    ]);
  });
});
