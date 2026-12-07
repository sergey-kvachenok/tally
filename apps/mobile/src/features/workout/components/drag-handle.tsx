import { MESSAGE_KEY } from '@tally/shared/i18n';
import { memo, useRef } from 'react';
import { type AccessibilityActionEvent, PanResponder, View } from 'react-native';

import { GripIcon } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { type DragController, useWorkoutContext } from '../hooks/workout-ui-store';

const responderOf = (cardId: string, drag: DragController) =>
  PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      drag.start(cardId);
    },
    onPanResponderMove: (_e, g) => {
      drag.move(g.dy);
    },
    onPanResponderRelease: (_e, g) => {
      drag.drop(cardId, g.dy);
    },
    onPanResponderTerminate: () => {
      drag.drop(cardId, 0);
    },
  });

/** The grip on the right of a card: drag to reorder (one ReorderExercise on drop). */
export const DragHandle = memo(function DragHandle({
  cardId,
  title,
}: {
  readonly cardId: string;
  readonly title: string;
}) {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const { drag } = useWorkoutContext();
  // Created once: a re-render during a drag never replaces the responder handling it.
  const responder = useRef(responderOf(cardId, drag)).current;
  const onAction = (event: AccessibilityActionEvent) => {
    drag.step(cardId, event.nativeEvent.actionName === 'increment' ? 1 : -1);
  };
  return (
    <View
      testID={`card-drag-${cardId}`}
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={format({ key: MESSAGE_KEY.CardMove, params: { exercise: title } })}
      accessibilityActions={[
        { name: 'decrement', label: t(MESSAGE_KEY.CardMoveUp) },
        { name: 'increment', label: t(MESSAGE_KEY.CardMoveDown) },
      ]}
      onAccessibilityAction={onAction}
      style={{
        width: theme.layout.dragHandleWidth,
        minHeight: theme.touch.minDp,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <GripIcon color={theme.colors.textSecondary} />
    </View>
  );
});
