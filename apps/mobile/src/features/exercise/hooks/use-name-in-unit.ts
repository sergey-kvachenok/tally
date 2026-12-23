import type { MessageKey } from '@tally/shared/i18n';

import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

/** Writes the name of a number with its unit, when it has one. */
export const useNameInUnit = (): ((name: MessageKey, unit: MessageKey | null) => string) => {
  const t = useMessages();
  const format = useFormatMessage();
  return (name, unit) =>
    unit === null ? t(name) : format({ key: name, params: { unit: t(unit) } });
};
