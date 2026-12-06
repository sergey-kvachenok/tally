import type { Locale } from '../model/constants';
import { MESSAGES } from './catalog';
import type { MessageKey } from './keys';

// A message with parameters: `{name}` in the catalog value is replaced by params.name.
// Numbers are formatted for the locale; a nested MessageRef (e.g. a unit) is translated too.

export type MessageParam = string | number | MessageRef;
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
  return typeof param === 'string' ? param : formatMessage(locale, param);
};

/** The text of a message in a locale; a missing parameter stays visible as `{name}`. */
export const formatMessage = (locale: Locale, ref: MessageRef): string =>
  MESSAGES[locale][ref.key].replace(PLACEHOLDER, (whole, name: string) => {
    const param = ref.params?.[name];
    return param === undefined ? whole : formatParam(locale, param);
  });
