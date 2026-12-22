import { LOCALE, type Locale } from '../model/constants';

/** The interface languages in the order of requirements 8 «Язык», each named in itself. */
export const LOCALE_NAMES = [
  { locale: LOCALE.En, name: 'English' },
  { locale: LOCALE.Ru, name: 'Русский' },
  { locale: LOCALE.Pl, name: 'Polski' },
] as const satisfies readonly { readonly locale: Locale; readonly name: string }[];
