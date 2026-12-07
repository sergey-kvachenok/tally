import { type ComponentRef, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';

import { appStore } from '@/lib/store/app-store';

import { CARD_FOLD_DELAY_MS } from '../constants';
import { selectActiveCardId } from '../lib/feed-selectors';
import { type CardLayout, setUi, type WorkoutUiStore } from './workout-ui-store';

/**
 * The open card follows the active row a second after "✓" moved it to another card, and the
 * feed scrolls to it; after a reorder the open card stays where it was on screen.
 */
export const useFollowActive = (
  ui: WorkoutUiStore,
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
) => {
  const [layouts] = useState(() => new Map<string, CardLayout>());
  const scrollY = useRef(0);
  const reordered = useRef(false);
  useEffect(() => {
    if (ui.getState().expandedCardId === null)
      setUi(ui, { expandedCardId: selectActiveCardId(appStore.getState()) });
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = appStore.subscribe((state, previous) => {
      if (state.cardIds !== previous.cardIds) reordered.current = true;
      const active = selectActiveCardId(state);
      if (active === selectActiveCardId(previous) || active === null) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        setUi(ui, { expandedCardId: active });
        const y = layouts.get(active)?.y;
        if (y !== undefined) scroll.current?.scrollTo({ y, animated: true });
      }, CARD_FOLD_DELAY_MS);
    });
    return () => {
      unsubscribe();
      if (timer !== null) clearTimeout(timer);
    };
  }, [ui, scroll, layouts]);
  const onCardLayout = useCallback(
    (cardId: string, layout: CardLayout) => {
      const before = layouts.get(cardId);
      layouts.set(cardId, layout);
      const open = ui.getState().expandedCardId === cardId;
      if (open && reordered.current && before !== undefined && before.y !== layout.y) {
        reordered.current = false;
        scrollY.current += layout.y - before.y;
        scroll.current?.scrollTo({ y: scrollY.current, animated: false });
      }
    },
    [layouts, ui, scroll],
  );
  const onScroll = useCallback((y: number) => {
    scrollY.current = y;
  }, []);
  return { layouts, onCardLayout, onScroll };
};
