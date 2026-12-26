import { MESSAGE_KEY } from '@tally/shared/i18n';

import { useFormatMessage } from '@/lib/i18n/use-format-message';

/** What a set is called by its place, and that it is done. */
export const useSetTitle = (): ((index: number, isDone: boolean) => string) => {
  const format = useFormatMessage();
  return (index, isDone) =>
    format({
      key: isDone ? MESSAGE_KEY.SetNumberDone : MESSAGE_KEY.SetNumber,
      params: { number: index + 1 },
    });
};
