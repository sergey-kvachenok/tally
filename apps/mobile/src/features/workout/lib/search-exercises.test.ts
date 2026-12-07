import { catalogName, ownName } from '@tally/shared/i18n';
import { describe, expect, it } from 'vitest';

import type { ExerciseOption } from '@/lib/library/exercise-option';

import { prepareOptions, searchExercises } from './search-exercises';

const option = (
  key: string,
  name: ExerciseOption['name'],
  synonyms: string[] = [],
): ExerciseOption => ({
  key,
  exerciseId: null,
  catalogId: key,
  name,
  synonyms,
  type: 'weight_reps',
  equipment: null,
  stepKg: 2.5,
  stepLb: 5,
});

const raw = [
  option('bench', catalogName({ ru: 'Жим лёжа', en: 'Bench press', pl: 'Wyciskanie leżąc' }), [
    'Жим штанги лёжа',
  ]),
  option('squat', catalogName({ ru: 'Присед', en: 'Squat', pl: 'Przysiad' })),
  option('own', ownName('Тяга Т-грифа')),
];
const options = prepareOptions(raw, 'ru');

describe('searchExercises', () => {
  it('finds by any language and by synonym, ignoring case and ё', () => {
    expect(searchExercises(options, 'bench', 'ru').options.map((p) => p.option.key)).toEqual([
      'bench',
    ]);
    expect(searchExercises(options, 'штанги лежа', 'ru').options.map((p) => p.option.key)).toEqual([
      'bench',
    ]);
    expect(searchExercises(options, 'PRZYSIAD', 'pl').options.map((p) => p.option.key)).toEqual([
      'squat',
    ]);
  });

  it('offers "Create" unless a name matches exactly', () => {
    expect(searchExercises(options, 'Присед', 'ru').canCreate).toBe(false);
    expect(searchExercises(options, 'Hip thrust', 'en').canCreate).toBe(true);
    expect(searchExercises(options, '  ', 'en')).toMatchObject({ canCreate: false });
  });

  it('lists names that start with the query first', () => {
    expect(searchExercises(options, 'т', 'ru').options.map((p) => p.option.key)).toEqual([
      'own',
      'bench',
    ]);
  });
});
