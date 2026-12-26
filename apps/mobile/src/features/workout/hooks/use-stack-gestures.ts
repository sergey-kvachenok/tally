import { COMMAND_KIND } from '@tally/shared/commands';
import type { WorkoutExercise } from '@tally/shared/model';
import { useCallback, useContext } from 'react';

import { OneAtATimeContext, takeFocusedField } from '@/components/ui';
import { readAppState } from '@/lib/store/use-app-store';

import { readSets, readSetToDo } from '../lib/read-workout';
import { useCardGesture } from './use-card-gesture';
import { openSet, readWorkoutUi, spreadCard } from './workout-ui-store';

/**
 * What the user does to the pages of an open card. What is being typed is taken first, and a refused
 * text keeps the page; other things come under the finger, so a second fast tap is not for them.
 */
export const useStackGestures = ({
  id: cardId,
  workoutId,
}: Pick<WorkoutExercise, 'id' | 'workoutId'>) => {
  const gesture = useCardGesture(cardId);
  const oneAtATime = useContext(OneAtATimeContext);
  const turnPage = useCallback(
    (turn: () => void) => {
      oneAtATime(() => {
        if (takeFocusedField()) turn();
      });
    },
    [oneAtATime],
  );
  const setToDo = useCallback(
    () =>
      readAppState((state) =>
        readSetToDo(state, workoutId, cardId, readWorkoutUi().setIds[cardId] ?? null),
      ),
    [cardId, workoutId],
  );
  const spread = useCallback(() => {
    turnPage(() => {
      spreadCard(cardId, true);
    });
  }, [cardId, turnPage]);
  const fold = useCallback(() => {
    turnPage(() => {
      const setId = setToDo();
      if (setId !== null) openSet({ cardId, setId });
      spreadCard(cardId, false);
    });
  }, [cardId, setToDo, turnPage]);
  const openAt = useCallback(
    (index: number) => {
      turnPage(() => {
        const set = readAppState((state) => readSets(state, cardId)[index]);
        if (set === undefined) return;
        openSet({ cardId, setId: set.id });
        spreadCard(cardId, false);
      });
    },
    [cardId, turnPage],
  );
  const add = useCallback(() => {
    turnPage(() => {
      // Asked before there is one more: the new one waits at the end.
      const waiting = setToDo();
      let added = '';
      const isAdded = gesture({
        kind: COMMAND_KIND.AddWorkoutSet,
        payload: ({ newId }) => {
          added = newId();
          return { id: added, workoutExerciseId: cardId };
        },
      });
      if (!isAdded) return;
      openSet({ cardId, setId: waiting ?? added });
      spreadCard(cardId, true);
    });
  }, [cardId, gesture, setToDo, turnPage]);
  return { spread, fold, openAt, add };
};
