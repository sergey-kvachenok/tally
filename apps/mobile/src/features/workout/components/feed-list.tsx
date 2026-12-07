import type { WorkoutDraft } from '@tally/shared/model';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { dropIndex, moveId } from '../lib/drag-order';
import type { CardView } from '../lib/feed-view';
import { CollapsedCard } from './collapsed-card';
import { ExpandedCard } from './expanded-card';
import type { FeedUi } from './feed-ui';
import { SkippedCard } from './skipped-card';

type Props = {
  readonly cards: readonly CardView[];
  readonly draft: WorkoutDraft | null;
  readonly ui: FeedUi;
};

type Drag = { readonly cardId: string; readonly dy: number };

/** The cards in feed order; one open, the others folded, skipped ones last; drag to reorder. */
export const FeedList = ({ cards, draft, ui }: Props) => {
  const { theme } = useTheme();
  const heights = useRef(new Map<string, number>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const live = cards.filter((c) => !c.skipped);
  const skipped = cards.filter((c) => c.skipped);
  const { reorder } = ui.actions;
  const drop = useCallback(
    (cardId: string, to: (from: number) => number) => {
      setDrag(null);
      const ids = live.map((c) => c.card.id);
      const from = ids.indexOf(cardId);
      const target = Math.min(Math.max(to(from), 0), ids.length - 1);
      if (from < 0 || target === from) return;
      reorder([...moveId(ids, from, target), ...skipped.map((c) => c.card.id)]);
    },
    [live, skipped, reorder],
  );
  const dragOf = (cardId: string) => ({
    onMove: (dy: number) => {
      setDrag({ cardId, dy });
    },
    onDrop: (dy: number) => {
      drop(cardId, (from) =>
        dropIndex(
          live.map((c) => heights.current.get(c.card.id) ?? theme.touch.actionDp),
          from,
          dy,
        ),
      );
    },
    onStepMove: (direction: 1 | -1) => {
      drop(cardId, (from) => from + direction);
    },
  });
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {live.map((view) => (
        <View
          key={view.card.id}
          onLayout={(event) =>
            heights.current.set(view.card.id, event.nativeEvent.layout.height + theme.spacing.sm)
          }
          style={
            drag?.cardId === view.card.id
              ? { transform: [{ translateY: drag.dy }], zIndex: 1, opacity: theme.opacity.pressed }
              : null
          }
        >
          {ui.expandedCardId === view.card.id ? (
            <ExpandedCard view={view} draft={draft} ui={ui} />
          ) : (
            <CollapsedCard view={view} ui={ui} drag={dragOf(view.card.id)} />
          )}
        </View>
      ))}
      {skipped.map((view) => (
        <SkippedCard key={view.card.id} view={view} ui={ui} />
      ))}
    </View>
  );
};
