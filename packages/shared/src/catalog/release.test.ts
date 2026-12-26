import { describe, expect, it } from 'vitest';

import { type CatalogSeed, catalogSeedSchema } from '../model/catalog-seed';
import { CYCLING, DEADLIFT, JUMP_ROPE, makeCatalog, PLANK, SQUAT } from '../testing/catalog';
import source from './catalog.json';
import {
  catalogRecordProblems,
  catalogReleaseRefusals,
  releasedCatalogOf,
  releasedCatalogSchema,
} from './release';
import record from './released-catalog.generated.json';

const RETIRED_DEADLIFT = { ...DEADLIFT, isRetired: true };
const RENAMED_SQUAT = { ...SQUAT, names: { ...SQUAT.names, en: 'Back squat' } };

/** What version 3 released: four exercises, one of them already retired. */
const released = releasedCatalogOf(makeCatalog(3, SQUAT, PLANK, JUMP_ROPE, RETIRED_DEADLIFT));
const refusalsOf = (version: number, ...exercises: readonly object[]) =>
  catalogReleaseRefusals(makeCatalog(version, ...exercises), released);

describe('a source over the released catalog', () => {
  it('may be the same, in any order of the exercises, the synonyms and the cardio fields', () => {
    const twoWords = (...ru: readonly string[]) => ({ ...PLANK, synonyms: { ru, en: [], pl: [] } });
    const before = releasedCatalogOf(makeCatalog(3, SQUAT, twoWords('a', 'b'), JUMP_ROPE));
    const rope = { ...JUMP_ROPE, cardioFields: ['reps', 'time'] };
    const after = makeCatalog(3, rope, twoWords('b', 'a'), SQUAT);
    expect(catalogRecordProblems(after, before)).toEqual([]);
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

describe('the record of a release', () => {
  it('holds the version, a digest, and what each exercise records', () => {
    const { contentDigest, ...rest } = releasedCatalogOf(makeCatalog(3, JUMP_ROPE, DEADLIFT));
    expect(contentDigest).toMatch(/^[0-9a-f]{16}$/);
    expect(rest).toEqual({
      catalogVersion: 3,
      exercises: {
        deadlift: { type: 'weight_reps' },
        'jump-rope': { type: 'cardio', cardioFields: ['reps', 'time'] },
      },
    });
  });

  it('differs from the source until the release is recorded', () => {
    const next = makeCatalog(4, SQUAT, PLANK, JUMP_ROPE, RETIRED_DEADLIFT, CYCLING);
    expect(catalogRecordProblems(next, released)).toEqual([
      expect.stringContaining('Run `pnpm catalog:release`'),
    ]);
    expect(catalogRecordProblems(next, releasedCatalogOf(next))).toEqual([]);
  });
});

describe('catalog.json', () => {
  const seed = catalogSeedSchema.parse(source);
  const lastReleased = releasedCatalogSchema.parse(record);

  // Read-only: only `pnpm catalog:release` writes the record.
  it('agrees with its record', () => {
    const problems = catalogRecordProblems(seed, lastReleased);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('does not pass with one exercise replaced by another', () => {
    const replaced: CatalogSeed = {
      catalogVersion: lastReleased.catalogVersion + 1,
      exercises: seed.exercises.map((entry) =>
        entry.slug === 'back-squat' ? { ...entry, slug: 'another-squat' } : entry,
      ),
    };
    expect(catalogReleaseRefusals(replaced, lastReleased)).toEqual([
      { kind: 'lost', slug: 'back-squat' },
    ]);
  });
});
