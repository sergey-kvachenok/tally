import { useMessages } from '@/lib/i18n/use-messages';

import { TYPE_ICON, TYPE_LABEL } from '../constants';
import { useExerciseField } from './use-library';

/**
 * What a row of a list shows of an exercise and says of it: the icon of its type, its name and the synonym
 * a search found it by; null when there is no such exercise.
 */
export const useExerciseRow = (id: string, synonym: string | null) => {
  const t = useMessages();
  const name = useExerciseField(id, 'name');
  const type = useExerciseField(id, 'type');
  if (name === undefined || type === undefined) return null;
  return {
    sign: TYPE_ICON[type],
    title: name,
    note: synonym ?? undefined,
    accessibilityLabel: [name, synonym, t(TYPE_LABEL[type])]
      .filter((text) => text !== null)
      .join(', '),
  };
};
