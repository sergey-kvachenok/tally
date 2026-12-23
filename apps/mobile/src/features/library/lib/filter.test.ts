import { describe, expect, it } from 'vitest';

import { shippedCatalogView } from '@/lib/db/shipped-catalog';

import { groupTiles, inGroup, ofType, typesAmong } from './filter';
import { type LibraryExercise, libraryIn } from './library';

// Requirements 4.1, 4.2 and 4.4 on the catalog the app ships; the counts were made by hand from
// supabase/seed/catalog.json, version 2.

const { exercises } = libraryIn(
  { catalog: shippedCatalogView(), own: {}, edits: {}, archived: {} },
  'ru',
);
const tiles = (...args: Parameters<typeof groupTiles>) =>
  groupTiles(...args).map(({ group, count }) => `${group} ${String(count)}`);

describe('the tiles', () => {
  it('are the twelve muscle groups in the order of requirements 2.2', () => {
    expect(tiles(exercises, null)).toEqual([
      'chest 15',
      'upper_back 10',
      'lats 9',
      'shoulders 17',
      'biceps 11',
      'triceps 9',
      'forearms 4',
      'core 19',
      'quads 24',
      'hamstrings 10',
      'glutes 10',
      'calves 4',
    ]);
  });

  it('with a chosen type count it alone, and the groups without it are not shown', () => {
    expect(tiles(exercises, 'time')).toEqual(['shoulders 1', 'forearms 2', 'core 5', 'quads 2']);
  });

  it('without a chosen type show an empty group too', () => {
    const [squat] = inGroup(exercises, 'quads');
    const only: LibraryExercise[] = squat === undefined ? [] : [squat];
    expect(tiles(only, null)).toHaveLength(12);
    expect(tiles(only, null)).toContain('chest 0');
  });
});

describe('the types of a group', () => {
  it.each([
    ['shoulders', ['weight_reps', 'bodyweight', 'time']],
    ['forearms', ['weight_reps', 'time']],
    ['biceps', ['weight_reps']],
  ] as const)('are those it has, in the order of the row: %s', (group, types) => {
    expect(typesAmong(inGroup(exercises, group))).toEqual(types);
  });
});

describe('the lists', () => {
  it('are by name in the alphabet of the language', () => {
    const cardio = (locale: 'ru' | 'en' | 'pl') =>
      ofType(
        libraryIn({ catalog: shippedCatalogView(), own: {}, edits: {}, archived: {} }, locale)
          .exercises,
        'cardio',
      ).map(({ name }) => name);
    expect(cardio('ru')).toEqual([
      'Бег',
      'Велосипед',
      'Велотренажёр',
      'Гребной тренажёр',
      'Плавание',
      'Скакалка',
      'Степпер',
      'Ходьба на дорожке',
      'Эллипс',
    ]);
    expect(cardio('pl')).toEqual([
      'Bieganie',
      'Marsz na bieżni',
      'Orbitrek',
      'Pływanie',
      'Rower',
      'Rower stacjonarny',
      'Schodki',
      'Skakanka',
      'Wioślarz',
    ]);
  });
});
