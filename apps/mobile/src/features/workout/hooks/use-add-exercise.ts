import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { cardExerciseOf, startSets } from '@tally/shared/workout';
import { useCallback } from 'react';

import { readCatalogEditSets, readOwnSets, selectOwnExercises } from '@/lib/store/selectors';
import { showDone } from '@/lib/store/show-message';
import { readAppState } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';

import { openCard } from './workout-ui-store';

/** Puts an exercise of the library at the end of the workout and opens it; false when it could not. */
export const useAddExercise = (workoutId: string): ((id: string, name: string) => boolean) => {
  const gesture = useGesture();
  return useCallback(
    (id, name) => {
      let cardId = '';
      const state = readAppState((now) => now);
      const isOwn = id in selectOwnExercises(state);
      const library = isOwn ? readOwnSets(state, id) : readCatalogEditSets(state, id);
      const isAdded = gesture({
        kind: COMMAND_KIND.AddWorkoutExercise,
        source: COMMAND_SOURCE.Ui,
        payload: ({ newId }) => {
          cardId = newId();
          return {
            id: cardId,
            workoutId,
            ...cardExerciseOf(id, isOwn),
            sets: [...startSets({ library }, newId)],
          };
        },
      });
      if (!isAdded) return false;
      openCard(cardId);
      showDone({ key: MESSAGE_KEY.ToastWorkoutAdded, params: { name } });
      return true;
    },
    [gesture, workoutId],
  );
};
