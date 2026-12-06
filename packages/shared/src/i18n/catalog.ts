import { LOCALE, type Locale } from '../model/constants';
import type { Messages } from './keys';
import { en } from './messages/en';
import { pl } from './messages/pl';
import { ru } from './messages/ru';

export const MESSAGES: Readonly<Record<Locale, Messages>> = {
  [LOCALE.Ru]: ru,
  [LOCALE.En]: en,
  [LOCALE.Pl]: pl,
};
