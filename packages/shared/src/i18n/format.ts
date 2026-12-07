import type { Locale } from '../model/constants';
import { MESSAGES } from './catalog';
import type { MessageKey } from './keys';
import { isLocalizedName, type LocalizedName, nameIn } from './localized-name';

// A message with parameters: `{name}` in the catalog value is replaced by params.name.
// Numbers are formatted for the locale; a nested MessageRef (e.g. a unit) is translated too;
// a LocalizedName (an exercise) is named in the locale.

export type MessageParam = string | number | MessageRef | LocalizedName;
export type MessageRef = {
  readonly key: MessageKey;
  readonly params?: Readonly<Record<string, MessageParam>>;
};

const PLACEHOLDER = /\{(\w+)\}/g;
const MAX_FRACTION_DIGITS = 2;

/** The parameter names a catalog value uses, in order of appearance. */
export const placeholdersOf = (template: string): readonly string[] =>
  [...template.matchAll(PLACEHOLDER)].map((match) => match[1] ?? '');

const numberFormats = new Map<Locale, Intl.NumberFormat>();

/** One NumberFormat per locale (creating one per call is slow on a phone). */
export const numberFormatOf = (locale: Locale): Intl.NumberFormat => {
  const cached = numberFormats.get(locale);
  if (cached !== undefined) return cached;
  const format = new Intl.NumberFormat(locale, {
    maximumFractionDigits: MAX_FRACTION_DIGITS,
    useGrouping: false,
  });
  numberFormats.set(locale, format);
  return format;
};

const formatParam = (locale: Locale, param: MessageParam): string => {
  if (typeof param === 'number') return numberFormatOf(locale).format(param);
  if (typeof param === 'string') return param;
  return isLocalizedName(param) ? nameIn(locale, param) : formatMessage(locale, param);
};

/** The text of a message in a locale; a missing parameter stays visible as `{name}`. */
export const formatMessage = (locale: Locale, ref: MessageRef): string =>
  MESSAGES[locale][ref.key].replace(PLACEHOLDER, (whole, name: string) => {
    const param = ref.params?.[name];
    return param === undefined ? whole : formatParam(locale, param);
  });

const pluralRules = new Map<Locale, Intl.PluralRules>();

/** One PluralRules per locale ("1 подход", "2 подхода", "5 подходов"). */
export const pluralRulesOf = (locale: Locale): Intl.PluralRules => {
  const cached = pluralRules.get(locale);
  if (cached !== undefined) return cached;
  const rules = new Intl.PluralRules(locale);
  pluralRules.set(locale, rules);
  return rules;
};

/** The word keys of a counted noun per plural category ("1 подход", "2 подхода", "5 подходов"). */
export type PluralWords = {
  readonly one: MessageKey;
  readonly few: MessageKey;
  readonly many: MessageKey;
  readonly other: MessageKey;
};

/** The word key for `count` by the locale's plural rules; `other` for any other category. */
export const pluralWordKey = (locale: Locale, count: number, words: PluralWords): MessageKey => {
  const category = pluralRulesOf(locale).select(count);
  return category in words ? words[category as keyof PluralWords] : words.other;
};
