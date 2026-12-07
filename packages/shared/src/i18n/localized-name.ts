import { DEFAULT_LOCALE, type Locale } from '../model/constants';

// A name that exists per locale (a catalog exercise) or once (an own exercise): the screen and
// the toasts pick the reader's locale, else the fallback. A message parameter, like a number.

export type LocalizedNames = Readonly<Partial<Record<Locale, string>>>;

export type LocalizedName = {
  readonly names: LocalizedNames;
  /** Shown when the locale has no name: the own name, or the catalog name in DEFAULT_LOCALE. */
  readonly fallback: string;
};

/** An own name: the same text in every locale. */
export const ownName = (name: string): LocalizedName => ({ names: {}, fallback: name });

/** Catalog names per locale; the fallback is the default locale's, else any. */
export const catalogName = (names: LocalizedNames): LocalizedName => ({
  names,
  fallback: names[DEFAULT_LOCALE] ?? Object.values(names).find(Boolean) ?? '',
});

/** The name in a locale. */
export const nameIn = (locale: Locale, name: LocalizedName): string =>
  name.names[locale] ?? name.fallback;

export const isLocalizedName = (value: unknown): value is LocalizedName =>
  typeof value === 'object' && value !== null && 'names' in value && 'fallback' in value;
