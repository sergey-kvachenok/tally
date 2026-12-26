import { z } from 'zod';

import { catalogSlugSchema } from '../model/catalog';
import { type CatalogSeed, catalogSeedSchema } from '../model/catalog-seed';
import { CARDIO_FIELD, EXERCISE_TYPE } from '../model/exercise-constants';
import { canonicalText, digestOf } from './content-digest';

// Whether a change of the catalog's source may be released over the catalog as last released
// (decisions/data-model.md, "A change of the catalog is held to what was released"). The record beside
// the source, released-catalog.generated.json, says what is released once it is on `develop`:
// scripts/release-catalog.mjs holds the source to the record there and writes the new one,
// release.test.ts checks that the committed two agree. The app loads neither.

/** What a set of the exercise records. */
const recordedSchema = z.strictObject({
  type: z.enum(EXERCISE_TYPE),
  cardioFields: z.array(z.enum(CARDIO_FIELD)).optional(),
});

export const releasedCatalogSchema = z.strictObject({
  catalogVersion: catalogSeedSchema.shape.catalogVersion,
  contentDigest: z.string(),
  /** By slug, the retired ones too. */
  exercises: z.record(catalogSlugSchema, recordedSchema),
});
export type ReleasedCatalog = z.infer<typeof releasedCatalogSchema>;

const isSame = (a: unknown, b: unknown): boolean => canonicalText(a) === canonicalText(b);

const recordedOf = (entry: CatalogSeed['exercises'][number]) =>
  'cardioFields' in entry
    ? { type: entry.type, cardioFields: [...entry.cardioFields].sort() }
    : { type: entry.type };

/** The record of `seed` once it is released. */
export const releasedCatalogOf = ({ catalogVersion, exercises }: CatalogSeed): ReleasedCatalog => ({
  catalogVersion,
  contentDigest: digestOf(canonicalText(exercises)),
  exercises: Object.fromEntries(
    exercises
      .map((entry) => [entry.slug, recordedOf(entry)] as const)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  ),
});

const CATALOG_RELEASE_REFUSAL = {
  Lost: 'lost',
  OtherType: 'other_type',
  OtherCardioFields: 'other_cardio_fields',
  VersionNotRaised: 'version_not_raised',
  OlderVersion: 'older_version',
} as const;
type RefusalKind = (typeof CATALOG_RELEASE_REFUSAL)[keyof typeof CATALOG_RELEASE_REFUSAL];
type VersionRefusalKind =
  typeof CATALOG_RELEASE_REFUSAL.VersionNotRaised | typeof CATALOG_RELEASE_REFUSAL.OlderVersion;
type EntryRefusalKind = Exclude<RefusalKind, VersionRefusalKind>;
export type CatalogReleaseRefusal =
  | { readonly kind: EntryRefusalKind; readonly slug: string }
  | { readonly kind: VersionRefusalKind };

type Recorded = z.infer<typeof recordedSchema>;
const entryRefusal = (is: Recorded | undefined, was: Recorded): EntryRefusalKind | null => {
  if (is === undefined) return CATALOG_RELEASE_REFUSAL.Lost;
  if (is.type !== was.type) return CATALOG_RELEASE_REFUSAL.OtherType;
  return isSame(is, was) ? null : CATALOG_RELEASE_REFUSAL.OtherCardioFields;
};
const versionRefusal = (
  now: ReleasedCatalog,
  released: ReleasedCatalog,
): VersionRefusalKind | null => {
  if (now.catalogVersion > released.catalogVersion) return null;
  if (now.catalogVersion < released.catalogVersion) return CATALOG_RELEASE_REFUSAL.OlderVersion;
  return now.contentDigest === released.contentDigest
    ? null
    : CATALOG_RELEASE_REFUSAL.VersionNotRaised;
};

/** Everything that keeps `seed` from being released over `released`; empty: it may be. */
export const catalogReleaseRefusals = (
  seed: CatalogSeed,
  released: ReleasedCatalog,
): readonly CatalogReleaseRefusal[] => {
  const now = releasedCatalogOf(seed);
  const ofVersion = versionRefusal(now, released);
  return [
    ...Object.entries(released.exercises).flatMap(([slug, was]) => {
      const kind = entryRefusal(now.exercises[slug], was);
      return kind === null ? [] : [{ kind, slug }];
    }),
    ...(ofVersion === null ? [] : [{ kind: ofVersion }]),
  ];
};

const REFUSAL_TEXT: Readonly<Record<RefusalKind, string>> = {
  [CATALOG_RELEASE_REFUSAL.Lost]:
    'a released exercise is gone from catalog.json. Put it back; to take it out, mark it "isRetired": true.',
  [CATALOG_RELEASE_REFUSAL.OtherType]:
    'a released exercise has another type. Take the change back; retire it and add a new one instead.',
  [CATALOG_RELEASE_REFUSAL.OtherCardioFields]:
    'a released exercise has other cardio fields. Take the change back; retire it and add a new one instead.',
  [CATALOG_RELEASE_REFUSAL.VersionNotRaised]:
    'the content changed under a released catalogVersion. Raise it.',
  [CATALOG_RELEASE_REFUSAL.OlderVersion]:
    'catalogVersion is older than the released one. Raise it above that one.',
};
export const refusalText = (refusal: CatalogReleaseRefusal): string =>
  'slug' in refusal ? `${refusal.slug}: ${REFUSAL_TEXT[refusal.kind]}` : REFUSAL_TEXT[refusal.kind];

const DIFFERS_TEXT =
  'catalog.json and its record differ. Run `pnpm catalog:release`, which records the change or refuses it by the record of `develop`, and commit the record with it.';

/** What is wrong with the committed pair of source and record, and what to do; empty: nothing. */
export const catalogRecordProblems = (
  seed: CatalogSeed,
  record: ReleasedCatalog,
): readonly string[] =>
  isSame(releasedCatalogOf(seed), record)
    ? []
    : [DIFFERS_TEXT, ...catalogReleaseRefusals(seed, record).map(refusalText)];
