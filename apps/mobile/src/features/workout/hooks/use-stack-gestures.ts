import { useCallback, useContext } from 'react';

import { OneAtATimeContext, takeFocusedField } from '@/components/ui';
import { readAppState } from '@/lib/store/use-app-store';

import { readSets } from '../lib/read-workout';
import { openSet, spreadCard } from './workout-ui-store';

/**
 * What the user does to the pages of an open card. What is being typed is taken first, and a refused
 * text keeps the page; other things come under the finger, so a second fast tap is not for them.
 */
export const useStackGestures = (cardId: string) => {
  const oneAtATime = useContext(OneAtATimeContext);
  const turnPage = useCallback(
    (turn: () => void) => {
      oneAtATime(() => {
        if (takeFocusedField()) turn();
      });
    },
    [oneAtATime],
  );
  const spread = useCallback(() => {
    turnPage(() => {
      spreadCard(cardId, true);
    });
  }, [cardId, turnPage]);
  const fold = useCallback(() => {
    turnPage(() => {
      spreadCard(cardId, false);
    });
  }, [cardId, turnPage]);
  const openAt = useCallback(
    (index: number) => {
      turnPage(() => {
        const set = readAppState((state) => readSets(state, cardId)[index]);
        if (set !== undefined) openSet({ cardId, setId: set.id });
      });
    },
    [cardId, turnPage],
  );
  return { spread, fold, openAt };
};
