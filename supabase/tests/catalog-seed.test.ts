import { catalogSeedSchema } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import source from '../seed/catalog.json';

// The catalog source against requirements 2, spelled here as independent examples: what the
// schema lets an entry of each type hold, and the content the owner approved.

const seed = catalogSeedSchema.parse(source);

const localized = <T>(value: T) => ({ ru: value, en: value, pl: value });
const common = { slug: 'example', names: localized('Name'), synonyms: localized(['Other name']) };
const press = { ...common, type: 'weight_reps', equipment: 'barbell', muscleGroup: 'chest' };
const run = { ...common, type: 'cardio', cardioFields: ['distance', 'time'] };
const accepts = (...exercises: unknown[]) =>
  catalogSeedSchema.safeParse({ catalogVersion: 1, exercises }).success;

describe('an entry of the catalog source', () => {
  it.each([
    ['weight × reps with equipment', press],
    ['weight × reps, equipment not specified', { ...press, equipment: null }],
    ['bodyweight', { ...common, type: 'bodyweight', muscleGroup: 'lats' }],
    ['time', { ...common, type: 'time', muscleGroup: 'core' }],
    ['cardio', run],
    ['a retired one, whole as before', { ...press, isRetired: true }],
    ['a name of 60 characters', { ...press, names: localized('x'.repeat(60)) }],
  ])('may be %s', (_, entry) => {
    expect(accepts(entry)).toBe(true);
  });

  it.each([
    ['equipment requirements 2.3 do not list', { ...press, equipment: 'bodyweight' }],
    ['equipment on another type', { ...press, type: 'time' }],
    ['no group outside cardio', { ...press, muscleGroup: undefined }],
    ['a group on cardio', { ...run, muscleGroup: 'quads' }],
    ['equipment on cardio', { ...run, equipment: null }],
    ['cardio that records nothing', { ...run, cardioFields: [] }],
    ['cardio that records a field twice', { ...run, cardioFields: ['time', 'time'] }],
    ['a mark that says it is not retired', { ...press, isRetired: false }],
    ['secondary muscles', { ...press, secondary: [] }],
    ['a name of 61 characters', { ...press, names: localized('x'.repeat(61)) }],
    ['a language without a name', { ...press, names: { ru: 'Name', en: 'Name' } }],
    ['a synonym twice', { ...press, synonyms: localized(['Same', 'Same']) }],
  ])('may not hold %s', (_, entry) => {
    expect(accepts(entry)).toBe(false);
  });

  it('has a slug of its own, and there is at least one', () => {
    expect(accepts(press, run)).toBe(false);
    expect(accepts(press, { ...run, slug: 'another' })).toBe(true);
    expect(accepts()).toBe(false);
  });
});

/** The cardio list the owner approved on 2026-12-22: name, default fields, search words. */
const APPROVED_CARDIO = [
  ['Бег', ['distance', 'time'], ['беговая дорожка']],
  ['Ходьба на дорожке', ['distance', 'time'], ['ходьба']],
  ['Велосипед', ['distance', 'time'], ['велик']],
  ['Велотренажёр', ['time'], ['велосипед']],
  ['Гребной тренажёр', ['distance', 'time'], ['гребля']],
  ['Эллипс', ['time'], ['эллиптический тренажёр']],
  ['Степпер', ['time'], ['лестница']],
  ['Скакалка', ['time', 'reps'], ['прыжки на скакалке']],
  ['Плавание', ['distance', 'time'], ['бассейн']],
];

describe('catalog.json', () => {
  it('holds exactly the approved cardio exercises', () => {
    const cardio = seed.exercises.flatMap((entry) =>
      entry.type === 'cardio' ? [[entry.names.ru, entry.cardioFields, entry.synonyms.ru]] : [],
    );
    // The order of the entries in the file says nothing.
    expect(cardio).toHaveLength(APPROVED_CARDIO.length);
    expect(cardio).toEqual(expect.arrayContaining(APPROVED_CARDIO));
  });

  it('keeps the exercises the owner left out of cardio in their types', () => {
    const typeOf = (slug: string) => seed.exercises.find((entry) => entry.slug === slug)?.type;
    expect(typeOf('burpee')).toBe('bodyweight');
    expect(['mountain-climber', 'battle-rope', 'sled-push'].map(typeOf)).toEqual([
      'time',
      'time',
      'time',
    ]);
  });

  it('holds the exercises a gravitron assists as bodyweight: the help is a negative added weight', () => {
    const assisted = seed.exercises.filter((entry) => entry.names.ru.includes('в гравитроне'));
    expect(assisted.map((entry) => [entry.names.ru, entry.type])).toEqual([
      ['Брусья в гравитроне', 'bodyweight'],
      ['Подтягивания в гравитроне', 'bodyweight'],
    ]);
  });

  it('has an exercise in each of the 12 muscle groups of requirements 2.2', () => {
    const groups = seed.exercises.flatMap((entry) =>
      'muscleGroup' in entry ? [entry.muscleGroup] : [],
    );
    expect(new Set(groups).size).toBe(12);
  });
});
