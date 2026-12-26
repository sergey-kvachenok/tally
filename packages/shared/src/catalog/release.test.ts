import { describe, expect, it } from 'vitest';

import { CYCLING, DEADLIFT, JUMP_ROPE, makeCatalog, PLANK, SQUAT } from '../testing/catalog';
import source from './catalog.json';
import { catalogReleaseRefusals, comparedCatalogSchema } from './release';

const RETIRED_DEADLIFT = { ...DEADLIFT, isRetired: true };
const RENAMED_SQUAT = { ...SQUAT, names: { ...SQUAT.names, en: 'Back squat' } };

/** What version 3 released: four exercises, one of them already retired. */
const released = makeCatalog(3, SQUAT, PLANK, JUMP_ROPE, RETIRED_DEADLIFT);
const refusalsOf = (version: number, ...exercises: readonly object[]) =>
  catalogReleaseRefusals(makeCatalog(version, ...exercises), released);

describe('a source over the released catalog', () => {
  it('may be the same, in any order of the exercises, the synonyms and the cardio fields', () => {
    const twoWords = (...ru: readonly string[]) => ({ ...PLANK, synonyms: { ru, en: [], pl: [] } });
    const before = makeCatalog(3, SQUAT, twoWords('a', 'b'), JUMP_ROPE);
    const rope = { ...JUMP_ROPE, cardioFields: ['reps', 'time'] };
    const after = makeCatalog(3, rope, twoWords('b', 'a'), SQUAT);
    expect(catalogReleaseRefusals(after, before)).toEqual([]);
  });

  it.each([
    ['a new exercise', [SQUAT, PLANK, JUMP_ROPE, RETIRED_DEADLIFT, CYCLING]],
    ['one retired', [{ ...SQUAT, isRetired: true }, PLANK, JUMP_ROPE, RETIRED_DEADLIFT]],
    ['one renamed', [RENAMED_SQUAT, PLANK, JUMP_ROPE, RETIRED_DEADLIFT]],
  ])('may have %s under a newer version, and only there', (_, exercises) => {
    expect(refusalsOf(4, ...exercises)).toEqual([]);
    expect(refusalsOf(3, ...exercises)).toEqual([{ kind: 'version_not_raised' }]);
  });

  it.each([
    ['an exercise is lost', [PLANK, JUMP_ROPE, RETIRED_DEADLIFT], 'lost', 'squat'],
    ['a retired one is lost', [SQUAT, PLANK, JUMP_ROPE], 'lost', 'deadlift'],
    [
      'one has another type',
      [SQUAT, { ...PLANK, type: 'bodyweight' }, JUMP_ROPE, RETIRED_DEADLIFT],
      'other_type',
      'plank',
    ],
    [
      'a retired one has another type',
      [
        SQUAT,
        PLANK,
        JUMP_ROPE,
        { ...PLANK, slug: 'deadlift', names: DEADLIFT.names, isRetired: true },
      ],
      'other_type',
      'deadlift',
    ],
    [
      'one has other cardio fields',
      [SQUAT, PLANK, { ...JUMP_ROPE, cardioFields: ['time'] }, RETIRED_DEADLIFT],
      'other_cardio_fields',
      'jump-rope',
    ],
  ])('is refused when %s, under a newer version too', (_, exercises, kind, slug) => {
    expect(refusalsOf(4, ...exercises)).toEqual([{ kind, slug }]);
  });

  it('is refused under an older version', () => {
    expect(refusalsOf(2, SQUAT, PLANK, JUMP_ROPE, RETIRED_DEADLIFT)).toEqual([
      { kind: 'older_version' },
    ]);
  });
});

describe('a released source', () => {
  it('is read with a field, a type and a cardio field the schema of today does not know', () => {
    const old = [
      { slug: 'squat', type: 'weight_reps', secondary: ['glutes'] },
      { slug: 'old-one', type: 'stretching', cardioFields: ['steps'] },
    ];
    const read = comparedCatalogSchema.parse({ catalogVersion: 3, exercises: old });
    expect(read).toEqual({ catalogVersion: 3, exercises: old });
    expect(catalogReleaseRefusals(makeCatalog(3, SQUAT), read)).toEqual([
      { kind: 'lost', slug: 'old-one' },
      { kind: 'version_not_raised' },
    ]);
  });
});

describe('catalog.json', () => {
  it('is refused with one exercise replaced by another', () => {
    const replaced = {
      catalogVersion: source.catalogVersion + 1,
      exercises: source.exercises.map((entry) =>
        entry.slug === 'back-squat' ? { ...entry, slug: 'another-squat' } : entry,
      ),
    };
    expect(catalogReleaseRefusals(replaced, source)).toEqual([
      { kind: 'lost', slug: 'back-squat' },
    ]);
  });
});
