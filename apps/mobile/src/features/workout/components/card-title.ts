import { MESSAGE_KEY, nameIn } from '@tally/shared/i18n';

import { detectLocale } from '@/lib/i18n/use-messages';
import { translatorOf } from '@/lib/i18n/use-messages';

import type { CardMeta } from '../lib/feed-selectors';

/** The card's title in the reader's language; "Workout" when the exercise has no name. */
export const cardTitle = (meta: CardMeta | null): string =>
  meta?.name
    ? nameIn(detectLocale(), meta.name)
    : translatorOf(detectLocale())(MESSAGE_KEY.WorkoutTitle);
