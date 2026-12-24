import { cardioFlagsOf, EXERCISE_TYPE, NO_GROUP } from '@tally/shared/model';
import { makeArchivedExercise } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { shippedCatalogView } from '@/lib/db/shipped-catalog';
import { INITIAL_APP_STATE } from '@/lib/store/app-state';

import { type LibraryExercise, libraryIn } from './library';
import { lookalikeOf } from './lookalike';

// Requirements 4.6: 80% of the letter pairs of both names. The shares are counted by hand.

const named = (name: string): LibraryExercise => ({
  id: name,
  type: EXERCISE_TYPE.WeightReps,
  ...cardioFlagsOf([]),
  ...NO_GROUP,
  name,
  synonyms: [],
});
const found = (typed: string, ...names: readonly string[]) =>
  lookalikeOf(names.map(named), typed)?.name;

describe('the exercise a new name looks like', () => {
  // 4 of 5 pairs each: 80%. 7 of 9, 6 of 8: 78% and 75%.
  it.each([
    ['ru', 'Присес', 'Присед', 'Становаяяя', 'Стансваяяя'],
    ['en', 'Squata', 'Squats', 'Good marnin', 'Good mornin'],
    ['pl', 'Wspięc', 'Wspięć', 'Ściaganie', 'Ściąganie'],
  ])('in %s is found at 80%% and not under it', (_locale, at, like, under, unlike) => {
    expect(found(at, like)).toBe(like);
    expect(found(under, unlike)).toBeUndefined();
    expect(found(unlike, unlike)).toBe(unlike);
  });

  it('is compared without the case, the spaces, the signs and «ё»; its digits count', () => {
    expect(found('  жим ЛЕЖА ', 'Жим-лёжа')).toBe('Жим-лёжа');
    expect(found('Жим 21', 'Жим 45')).toBeUndefined();
    // Letters that only one of the languages has are letters.
    expect(found('żółć', 'Żółć')).toBe('Żółć');
  });

  it.each(['スクワット', '深蹲', 'סקוואט', 'سكوات', 'สควอท', 'स्क्वाट'])(
    'is found by a name in a script without cases: %s',
    (name) => {
      expect(found(name, 'Присед', name)).toBe(name);
      expect(found(name, 'Присед')).toBeUndefined();
    },
  );

  it('counts a pair as many times as it is there', () => {
    // «та» and «ат»: 2 of 2 pairs, but 2 of 7 of the longer name.
    expect(found('Тат', 'Татататa')).toBeUndefined();
  });

  it('is the most similar one, and none for a name too short to compare', () => {
    expect(found('Присед', 'Приседы', 'Присед', 'Приседт')).toBe('Присед');
    expect(found('', 'Присед')).toBeUndefined();
    expect(found('П', 'П')).toBeUndefined();
  });

  it('of the shipped catalog is found by the name shown in the language, not by a synonym', () => {
    const catalog = shippedCatalogView();
    const { exercises } = libraryIn(catalog, INITIAL_APP_STATE, 'ru');
    expect(lookalikeOf(exercises, 'планка')?.id).toBe('plank');
    expect(lookalikeOf(exercises, 'планка на локтях')).toBeUndefined();
    const row = makeArchivedExercise({ exerciseSlug: 'plank' });
    const archived = { ...INITIAL_APP_STATE, archivedExercises: { [row.id]: row } };
    expect(lookalikeOf(libraryIn(catalog, archived, 'ru').exercises, 'планка')).toBeUndefined();
  });
});
