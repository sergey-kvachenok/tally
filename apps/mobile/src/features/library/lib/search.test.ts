import type { Locale } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { shippedCatalogView } from '@/lib/db/shipped-catalog';

import { type LibraryExercise, libraryIn } from './library';
import { isSearch, search } from './search';

// Requirements 4.3. The catalog is the one the app ships; what a search must find in it is written by
// hand. The rules it has no case for run on exercises made here.

const catalog = shippedCatalogView();

/** What a search in the shipped catalog lists: per group, the names, with the synonym after a «~». */
const find = (query: string, locale: Locale = 'ru') => {
  const { exercises } = libraryIn({ catalog, own: {}, edits: {}, archived: {} }, locale);
  return search(exercises, query).map(({ group, found }) => [
    group,
    ...found.map(({ id, synonym }) => {
      const name = exercises.find((exercise) => exercise.id === id)?.name ?? id;
      return synonym === null ? name : `${name} ~ ${synonym}`;
    }),
  ]);
};

const made = (
  name: string,
  muscleGroup: LibraryExercise['muscleGroup'],
  ...synonyms: string[]
): LibraryExercise => ({
  id: name,
  type: 'weight_reps',
  muscleGroup,
  name,
  synonyms,
});

describe('the search of the library', () => {
  it.each(['брус отж', 'отж брус', '  Отжимания   на БРУСЬЯХ '])(
    'finds «Отжимания на брусьях» by the words of «%s», in any order and case',
    (query) => {
      expect(find(query)).toEqual([['chest', 'Отжимания на брусьях']]);
    },
  );

  it('shows the synonym that matched, and none when the name did', () => {
    expect(find('частичная становая')).toEqual([
      ['upper_back', 'Тяга с плинтов ~ частичная становая'],
    ]);
    expect(find('становая')).toEqual([
      ['upper_back', 'Тяга с плинтов ~ частичная становая'],
      ['quads', 'Становая с трэп-грифом'],
      ['hamstrings', 'Становая тяга'],
      ['glutes', 'Становая тяга сумо'],
    ]);
  });

  it('takes «е» for «ё» and «ё» for «е»', () => {
    const legRaises = ['Подъём ног в висе', 'Подъём ног в упоре', 'Подъём ног лёжа'];
    expect(find('подъем ног')).toEqual([['core', ...legRaises]]);
    expect(find('ПОДЪЁМ НОГ')).toEqual([['core', ...legRaises]]);
    expect(find('стёппер')).toEqual([['cardio', 'Степпер']]);
  });

  // «Тяга верхнего блока» has the synonyms «верхняя тяга» and «тяга к груди».
  it.each([
    ['two synonyms', 'верхняя груди'],
    ['the name and a synonym', 'блока груди'],
  ])('does not find an exercise whose words are split between %s', (_, query) => {
    expect(find('верхняя тяга')).toEqual([
      [
        'lats',
        'Тяга верхнего блока ~ верхняя тяга',
        'Тяга верхнего блока узким хватом ~ верхняя тяга узким',
      ],
    ]);
    expect(find(query)).toEqual([]);
  });

  it('lists cardio under its own name', () => {
    expect(find('гребля')).toEqual([['cardio', 'Гребной тренажёр ~ гребля']]);
  });

  it('puts an exact name first in its group', () => {
    expect(find('планка')).toEqual([['core', 'Планка', 'Боковая планка']]);
  });

  it('puts the group of an exact name first', () => {
    const exercises = [
      made('Жим', 'calves'),
      made('Жим лёжа', 'chest'),
      made('Жим ногами', 'quads'),
      made('Тяжёлый жим', 'calves'),
    ];
    const found = (query: string) =>
      search(exercises, query).map(({ group, found: rows }) => [
        group,
        ...rows.map(({ id }) => id),
      ]);
    expect(found(' жим ')).toEqual([
      ['calves', 'Жим', 'Тяжёлый жим'],
      ['chest', 'Жим лёжа'],
      ['quads', 'Жим ногами'],
    ]);
    expect(found('жи')).toEqual([
      ['chest', 'Жим лёжа'],
      ['quads', 'Жим ногами'],
      ['calves', 'Жим', 'Тяжёлый жим'],
    ]);
  });

  it('searches in the language it is given only', () => {
    expect(find('skull', 'en')).toEqual([['triceps', 'Skull crusher']]);
    expect(find('skull', 'pl')).toEqual([]);
    expect(find('wioślarz', 'pl')).toEqual([['cardio', 'Wioślarz']]);
  });

  it('finds nothing by a word no exercise has', () => {
    expect(find('йога')).toEqual([]);
  });

  it('is no search while only spaces are typed', () => {
    expect(isSearch('  ')).toBe(false);
    expect(isSearch(' ж')).toBe(true);
  });
});
