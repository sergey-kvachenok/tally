import { type MessageKey, MESSAGES } from '@tally/shared/i18n';
import { FALLBACK_LOCALE, type Locale, LOCALES } from '@tally/shared/model';
import { getLocales } from 'expo-localization';

import { selectLocale } from '../store/selectors';
import { useAppStore } from '../store/use-app-store';

// The interface language is the settings row's (requirements 8 «Язык»); until the phone has the
// row, the phone's own. The phone's is read once at start and again when the app returns to the
// foreground (refreshLocale); `t` is one stable function per locale. Nothing reads the system
// locale on a render path.

const isSupported = (code: string): code is Locale => (LOCALES as readonly string[]).includes(code);

const systemLocale = (): Locale => {
  // eslint-disable-next-line no-restricted-syntax -- the one reader of the system locale
  const code = getLocales().at(0)?.languageCode;
  return code !== undefined && code !== null && isSupported(code) ? code : FALLBACK_LOCALE;
};

let current: Locale = systemLocale();

/** The phone's language narrowed to LOCALES: what the first settings row starts with. */
export const detectLocale = (): Locale => current;

/** Re-reads the system language (on foreground); true when it changed. */
export const refreshLocale = (): boolean => {
  const next = systemLocale();
  const changed = next !== current;
  current = next;
  return changed;
};

/** The language of the interface; a change of the settings re-renders its readers. */
export const useLocale = (): Locale => useAppStore(selectLocale) ?? current;

type Translate = (key: MessageKey) => string;

const translators = new Map<Locale, Translate>();

/** The stable translator of a locale. */
const translatorOf = (locale: Locale): Translate => {
  const cached = translators.get(locale);
  if (cached !== undefined) return cached;
  const t: Translate = (key) => MESSAGES[locale][key];
  translators.set(locale, t);
  return t;
};

/** `t(key)` in the interface language; the same function while the language is the same. */
export const useMessages = (): Translate => translatorOf(useLocale());
