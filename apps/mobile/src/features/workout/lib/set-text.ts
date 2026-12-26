import type { Locale, SetNumbers } from '@tally/shared/model';

import { NO_NUMBER } from '@/components/ui';
import type { SetFieldLook } from '@/features/exercise';

/** Between the sets of a line. */
export const SET_SEPARATOR = ' · ';

/** The numbers of a set in one text: «80×8», «—×8». */
export const setText = (looks: readonly SetFieldLook[], set: SetNumbers, locale: Locale): string =>
  looks
    .map(({ field, rules }) => {
      const value = set[field];
      return value === null ? NO_NUMBER : rules.kind.format(locale, value);
    })
    .join('×');
