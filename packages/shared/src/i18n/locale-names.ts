import { type Locale, LOCALES } from '../model/constants';

/** Each interface language, named in itself. */
const LOCALE_NAME: Readonly<Record<Locale, string>> = {
  en: 'English',
  ru: 'Русский',
  pl: 'Polski',
};

/** Where each stands in the picker (requirements 8 «Язык»). */
const PICKER_PLACE: Readonly<Record<Locale, number>> = { en: 1, ru: 2, pl: 3 };

/** The interface languages with their names, in the order of the picker. */
export const LOCALE_NAMES: readonly { readonly locale: Locale; readonly name: string }[] = [
  ...LOCALES,
]
  .sort((a, b) => PICKER_PLACE[a] - PICKER_PLACE[b])
  .map((locale) => ({ locale, name: LOCALE_NAME[locale] }));
