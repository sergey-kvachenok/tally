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

const formatParam = (locale: Locale, param: MessageParam): string => {
  if (typeof param === 'number') {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: MAX_FRACTION_DIGITS }).format(
      param,
    );
  }
  if (typeof param === 'string') return param;
  return isLocalizedName(param) ? nameIn(locale, param) : formatMessage(locale, param);
};

/** The text of a message in a locale; a missing parameter stays visible as `{name}`. */
export const formatMessage = (locale: Locale, ref: MessageRef): string =>
  MESSAGES[locale][ref.key].replace(PLACEHOLDER, (whole, name: string) => {
    const param = ref.params?.[name];
    return param === undefined ? whole : formatParam(locale, param);
  });
