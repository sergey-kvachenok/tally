import type { Locale } from '../model/constants';
import { MESSAGES } from './catalog';
import type { MessageKey } from './keys';
import { type CountedNoun, countedWordKey } from './plural';

// A message with parameters: `{name}` in the catalog value is replaced by params.name.
// Numbers are formatted for the locale, a nested MessageRef is translated, and a counted thing
// is written as its number and the word in the form that number asks for («3 изменения»).

type Counted = { readonly count: number; readonly noun: CountedNoun };
type MessageParam = string | number | MessageRef | Counted;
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
const numberFormatOf = (locale: Locale): Intl.NumberFormat => {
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
  if ('noun' in param) {
    const word = MESSAGES[locale][countedWordKey(locale, param.count, param.noun)];
    return `${numberFormatOf(locale).format(param.count)} ${word}`;
  }
  return formatMessage(locale, param);
};

/** The text of a message in a locale; a missing parameter stays visible as `{name}`. */
export const formatMessage = (locale: Locale, ref: MessageRef): string =>
  MESSAGES[locale][ref.key].replace(PLACEHOLDER, (whole, name: string) => {
    const param = ref.params?.[name];
    return param === undefined ? whole : formatParam(locale, param);
  });
