import { COMMAND_KIND } from '@tally/shared/commands';
import type { StepChange } from '@tally/shared/exercise';
import { useCallback, useContext } from 'react';

import { OneAtATimeContext, takeFocusedField } from '@/components/ui';

import { useCardGesture } from './use-card-gesture';
import { showStepChoices, useIsStepOpen } from './workout-ui-store';

/** «Шаг веса» of a card: whether its choices are shown, and what a choice does. */
export const useWeightStep = (cardId: string) => {
  const gesture = useCardGesture(cardId);
  const oneAtATime = useContext(OneAtATimeContext);
  const isOpen = useIsStepOpen(cardId);
  const toggle = useCallback(() => {
    if (takeFocusedField()) showStepChoices(cardId, !isOpen);
  }, [cardId, isOpen]);
  const change = useCallback(
    (choice: StepChange, isChosen: boolean) => {
      const isChanged = gesture({
        kind: COMMAND_KIND.ChangeWorkoutWeightStep,
        payload: { id: cardId, change: choice },
      });
      if (!isChanged || !isChosen) return;
      showStepChoices(cardId, false);
      // «Готово» comes up under the finger: a second fast tap on a step is not for it. Only that is
      // said here, since «Готово» itself takes a step that is being typed.
      oneAtATime(() => undefined);
    },
    [cardId, gesture, oneAtATime],
  );
  return { isOpen, toggle, change };
};
