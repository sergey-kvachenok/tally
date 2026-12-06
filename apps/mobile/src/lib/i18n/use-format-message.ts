import { formatMessage, type MessageRef } from '@tally/shared/i18n';

import { detectLocale } from './use-messages';

export type FormatMessage = (ref: MessageRef) => string;

/** Formats a MessageRef (key + params) in the current locale: toast texts from describeCommand. */
export const useFormatMessage = (): FormatMessage => {
  const locale = detectLocale();
  return (ref) => formatMessage(locale, ref);
};
