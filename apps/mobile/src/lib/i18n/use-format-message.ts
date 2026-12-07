import { formatMessage, type MessageRef } from '@tally/shared/i18n';
import type { Locale } from '@tally/shared/model';

import { detectLocale } from './use-messages';

export type FormatMessage = (ref: MessageRef) => string;

const formatters = new Map<Locale, FormatMessage>();

/** Formats a MessageRef in the current locale; one stable function per locale. */
export const useFormatMessage = (): FormatMessage => {
  const locale = detectLocale();
  const cached = formatters.get(locale);
  if (cached !== undefined) return cached;
  const format: FormatMessage = (ref) => formatMessage(locale, ref);
  formatters.set(locale, format);
  return format;
};
