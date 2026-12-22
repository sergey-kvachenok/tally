import type { Locale } from '../model/constants';

const collators = new Map<Locale, Intl.Collator>();

/**
 * The order of two names in the alphabet of a language: «Ё» beside «Е», «Ł» after «L». One Collator per
 * locale (creating one per call is slow on a phone).
 */
export const compareNames = (locale: Locale, a: string, b: string): number => {
  const cached = collators.get(locale);
  const collator = cached ?? new Intl.Collator(locale);
  if (cached === undefined) collators.set(locale, collator);
  return collator.compare(a, b);
};
