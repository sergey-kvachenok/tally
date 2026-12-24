import type { ExerciseType } from '@tally/shared/model';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { type TypeFilter, typesAmong } from '../lib/filter';
import type { LibraryExercise } from '../lib/library';
import { chooseType, useTypeFilter } from './library-ui-store';

type GroupTypes = { readonly types: readonly ExerciseType[]; readonly filter: TypeFilter };

/**
 * The types of a group and the chosen one of them. A type the group does not have gives way to «Все»,
 * for the main screen too (as in the prototype), but only by the group the user looks at: one under
 * another tab leaves the choice alone.
 */
export const useGroupTypes = (
  exercises: readonly LibraryExercise[],
  isRead: boolean,
): GroupTypes => {
  const chosen = useTypeFilter();
  const types = typesAmong(exercises);
  const isMissing = isRead && chosen !== null && !types.includes(chosen);
  useFocusEffect(
    useCallback(() => {
      if (isMissing) chooseType(null);
    }, [isMissing]),
  );
  return { types, filter: isMissing ? null : chosen };
};
