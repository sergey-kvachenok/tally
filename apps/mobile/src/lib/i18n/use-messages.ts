import { type MessageKey, MESSAGES } from '@tally/shared/i18n';
import { DEFAULT_LOCALE, type Locale, LOCALES } from '@tally/shared/model';
import { getLocales } from 'expo-localization';

// The locale is read once at start and again when the app returns to the foreground
// (refreshLocale); `t` is one stable function per locale. Nothing reads the system locale on
// a render path.

const isSupported = (code: string): code is Locale => (LOCALES as readonly string[]).includes(code);

const systemLocale = (): Locale => {
  // eslint-disable-next-line no-restricted-syntax -- the one reader of the system locale
  const code = getLocales().at(0)?.languageCode;
  return code !== undefined && code !== null && isSupported(code) ? code : DEFAULT_LOCALE;
};

let current: Locale = systemLocale();

/** The current locale (system language narrowed to ru/en/pl). */
export const detectLocale = (): Locale => current;

/** Re-reads the system language (on foreground); true when it changed. */
export const refreshLocale = (): boolean => {
  const next = systemLocale();
  const changed = next !== current;
  current = next;
  return changed;
};

export type Translate = (key: MessageKey) => string;

const translators = new Map<Locale, Translate>();

/** The stable translator of a locale. */
export const translatorOf = (locale: Locale): Translate => {
  const cached = translators.get(locale);
  if (cached !== undefined) return cached;
  const t: Translate = (key) => MESSAGES[locale][key];
  translators.set(locale, t);
  return t;
};

/** `t(key)` in the current locale; the same function while the locale is the same. */
export const useMessages = (): Translate => translatorOf(current);
