import { type MessageKey, MESSAGES } from '@tally/shared/i18n';
import { DEFAULT_LOCALE, type Locale, LOCALES } from '@tally/shared/model';
import { getLocales } from 'expo-localization';

const isSupported = (code: string): code is Locale => (LOCALES as readonly string[]).includes(code);

/** System language narrowed to ru/en/pl; user_settings.locale overrides it from S2. */
export const detectLocale = (): Locale => {
  const code = getLocales().at(0)?.languageCode;
  if (!code) return DEFAULT_LOCALE;
  return isSupported(code) ? code : DEFAULT_LOCALE;
};

export type Translate = (key: MessageKey) => string;

export const useMessages = (): Translate => {
  const locale = detectLocale();
  return (key) => MESSAGES[locale][key];
};
