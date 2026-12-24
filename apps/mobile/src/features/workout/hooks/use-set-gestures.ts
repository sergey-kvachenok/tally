import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import type { SetField } from '@tally/shared/exercise';
import { nextTurn } from '@tally/shared/workout';
import { useCallback, useContext } from 'react';

import { OneAtATimeContext, takeFocusedField } from '@/components/ui';
import { readAppState } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';

import { readTurnCards } from '../lib/read-workout';
import { openCard } from './workout-ui-store';

/** What the user does to the open set of a workout. */
export const useSetGestures = (workoutId: string, setId: string) => {
  const gesture = useGesture();
  // «Готово» of the next set comes under the finger: a second fast tap was not meant for it.
  const oneAtATime = useContext(OneAtATimeContext);
  const change = useCallback(
    (field: SetField, value: number | null) => {
      gesture({
        kind: COMMAND_KIND.EditWorkoutSet,
        source: COMMAND_SOURCE.Ui,
        payload: { id: setId, [field]: value },
      });
    },
    [gesture, setId],
  );
  const complete = useCallback(() => {
    oneAtATime(() => {
      if (!takeFocusedField()) return;
      const isDone = gesture({
        kind: COMMAND_KIND.CompleteWorkoutSet,
        source: COMMAND_SOURCE.Ui,
        payload: ({ now }) => ({ id: setId, doneAt: now }),
      });
      if (!isDone) return;
      const next = readAppState((state) => nextTurn(readTurnCards(state, workoutId), setId));
      if (next !== null) openCard(next.cardId);
    });
  }, [gesture, oneAtATime, setId, workoutId]);
  return { change, complete };
};
