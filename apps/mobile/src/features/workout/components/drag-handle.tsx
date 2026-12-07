import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useMemo } from 'react';
import { PanResponder, View } from 'react-native';

import { UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly title: string;
  readonly testID: string;
  readonly onMove: (dy: number) => void;
  readonly onDrop: (dy: number) => void;
  /** TalkBack: one place up or down (every gesture has a non-drag path). */
  readonly onStepMove: (direction: 1 | -1) => void;
};

/** The ⋮⋮ handle on the right of a card: drag to reorder (manual ReorderExercise on drop). */
export const DragHandle = ({ title, testID, onMove, onDrop, onStepMove }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          onMove(g.dy);
        },
        onPanResponderRelease: (_e, g) => {
          onDrop(g.dy);
        },
        onPanResponderTerminate: () => {
          onDrop(0);
        },
      }),
    [onMove, onDrop],
  );
  return (
    <View
      testID={testID}
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={format({ key: MESSAGE_KEY.CardMove, params: { exercise: title } })}
      accessibilityActions={[
        { name: 'decrement', label: t(MESSAGE_KEY.CardMoveUp) },
        { name: 'increment', label: t(MESSAGE_KEY.CardMoveDown) },
      ]}
      onAccessibilityAction={(event) => {
        onStepMove(event.nativeEvent.actionName === 'increment' ? 1 : -1);
      }}
      style={{
        width: theme.layout.dragHandleWidth,
        minHeight: theme.touch.minDp,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <UiText size="title" tone="textSecondary">
        ⋮⋮
      </UiText>
    </View>
  );
};
