import { formatMessage, type MessageRef } from '@tally/shared/i18n';
import type { Locale } from '@tally/shared/model';

import { useLocale } from './use-messages';

type FormatMessage = (ref: MessageRef) => string;

const formatters = new Map<Locale, FormatMessage>();

/** Formats a MessageRef in the interface language; one stable function per locale. */
export const useFormatMessage = (): FormatMessage => {
  const locale = useLocale();
  const cached = formatters.get(locale);
  if (cached !== undefined) return cached;
  const format: FormatMessage = (ref) => formatMessage(locale, ref);
  formatters.set(locale, format);
  return format;
};
