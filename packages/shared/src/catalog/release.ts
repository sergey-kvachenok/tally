import { z } from 'zod';

import type { CatalogSeed } from '../model/catalog-seed';

// Whether the catalog's source may be released over the source as last released
// (decisions/data-model.md, "A change of the catalog is held to what was released").
// scripts/check-catalog.mjs reads the two and asks. The app does not load this file.

type EntryField = keyof Extract<CatalogSeed['exercises'][number], { cardioFields: unknown }>;

/**
 * A source as far as the comparison reads it, the rest of an entry kept as it is written. It asks for
 * less than catalogSeedSchema does, so a released source stays readable when that one gets stricter.
 */
export const comparedCatalogSchema = z.object({
  catalogVersion: z.number(),
  exercises: z.array(
    z.looseObject({
      slug: z.string(),
      type: z.string(),
      cardioFields: z.array(z.string()).optional(),
    } satisfies Partial<Record<EntryField, z.ZodType>>),
  ),
} satisfies Record<keyof CatalogSeed, z.ZodType>);
type ComparedCatalog = z.infer<typeof comparedCatalogSchema>;
type ComparedEntry = ComparedCatalog['exercises'][number];

/** One text for equal content: no list of the source has an order that says anything, nor have keys. */
const canonicalText = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalText).sort().join()}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, held]) => `"${key}":${canonicalText(held)}`);
  return `{${fields.sort().join()}}`;
};
const isSame = (a: unknown, b: unknown): boolean => canonicalText(a) === canonicalText(b);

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
type CatalogReleaseRefusal =
  | { readonly kind: EntryRefusalKind; readonly slug: string }
  | { readonly kind: VersionRefusalKind };

const entryRefusal = (
  is: ComparedEntry | undefined,
  was: ComparedEntry,
): EntryRefusalKind | null => {
  if (is === undefined) return CATALOG_RELEASE_REFUSAL.Lost;
  if (is.type !== was.type) return CATALOG_RELEASE_REFUSAL.OtherType;
  return isSame(is.cardioFields ?? [], was.cardioFields ?? [])
    ? null
    : CATALOG_RELEASE_REFUSAL.OtherCardioFields;
};
const versionRefusal = (
  source: ComparedCatalog,
  released: ComparedCatalog,
): VersionRefusalKind | null => {
  if (source.catalogVersion > released.catalogVersion) return null;
  if (source.catalogVersion < released.catalogVersion) return CATALOG_RELEASE_REFUSAL.OlderVersion;
  return isSame(source.exercises, released.exercises)
    ? null
    : CATALOG_RELEASE_REFUSAL.VersionNotRaised;
};

/** Everything that keeps `source` from being released over `released`; empty: it may be. */
export const catalogReleaseRefusals = (
  source: ComparedCatalog,
  released: ComparedCatalog,
): readonly CatalogReleaseRefusal[] => {
  const entries = new Map(source.exercises.map((entry) => [entry.slug, entry]));
  const ofVersion = versionRefusal(source, released);
  return [
    ...released.exercises.flatMap((was) => {
      const kind = entryRefusal(entries.get(was.slug), was);
      return kind === null ? [] : [{ kind, slug: was.slug }];
    }),
    ...(ofVersion === null ? [] : [{ kind: ofVersion }]),
  ];
};

const REFUSAL_TEXT: Readonly<Record<RefusalKind, string>> = {
  [CATALOG_RELEASE_REFUSAL.Lost]:
    'a released exercise is gone. Put it back; to take it out, mark it "isRetired": true.',
  [CATALOG_RELEASE_REFUSAL.OtherType]:
    'a released exercise has another type. Take the change back; retire it and add a new one instead.',
  [CATALOG_RELEASE_REFUSAL.OtherCardioFields]:
    'a released exercise has other cardio fields. Take the change back; retire it and add a new one instead.',
  [CATALOG_RELEASE_REFUSAL.VersionNotRaised]:
    'the content changed under the released catalogVersion. Raise it.',
  [CATALOG_RELEASE_REFUSAL.OlderVersion]:
    'catalogVersion is older than the released one. Raise it above that one.',
};
export const refusalText = (refusal: CatalogReleaseRefusal): string =>
  'slug' in refusal ? `${refusal.slug}: ${REFUSAL_TEXT[refusal.kind]}` : REFUSAL_TEXT[refusal.kind];
