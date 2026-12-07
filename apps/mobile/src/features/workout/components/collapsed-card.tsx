import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TYPE } from '@tally/shared/model';
import { View } from 'react-native';

import { SwipeRow, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { SWIPE_AUTO_CLOSE_MS, SWIPE_OPEN_DP } from '../constants';
import { cardSummaryOf } from '../lib/card-summary';
import type { CardView } from '../lib/feed-view';
import { rowColumns } from '../lib/format-value';
import { DragHandle } from './drag-handle';
import type { FeedUi } from './feed-ui';

export type DragProps = {
  readonly onMove: (dy: number) => void;
  readonly onDrop: (dy: number) => void;
  readonly onStepMove: (direction: 1 | -1) => void;
};

type Props = { readonly view: CardView; readonly ui: FeedUi; readonly drag: DragProps };

/** A folded card: name and one summary line; tap opens it, swipe left offers "Skip". */
export const CollapsedCard = ({ view, ui, drag }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const summary = cardSummaryOf(view.rows);
  const timed = view.type === EXERCISE_TYPE.Time;
  const [weight, reps] = rowColumns(detectLocale(), summary.values, view.unit, timed);
  const value = timed || summary.done ? weight : reps;
  const id = view.card.id;
  const line = format({
    key: MESSAGE_KEY.CardSummary,
    params: { count: summary.count, value: value === '' ? '—' : value },
  });
  return (
    <SwipeRow
      actionLabel={t(MESSAGE_KEY.Skip)}
      onAction={() => {
        ui.skip(id);
      }}
      testID={`card-swipe-${id}`}
      autoCloseMs={SWIPE_AUTO_CLOSE_MS}
      openDistance={SWIPE_OPEN_DP}
    >
      <View
        testID={`card-${id}`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: theme.touch.actionDp,
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radii.card,
          paddingLeft: theme.spacing.md,
        }}
      >
        <TapArea
          testID={`card-open-${id}`}
          accessibilityLabel={`${view.title}, ${line}`}
          onPress={() => {
            ui.expand(id);
          }}
          onLongPress={() => {
            ui.openCardMenu(view);
          }}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            paddingRight: theme.spacing.sm,
          }}
        >
          <UiText
            size="body"
            weight="semiBold"
            lines={1}
            tone={summary.done ? 'textSecondary' : 'text'}
            style={{ flex: 1 }}
          >
            {summary.done ? `${view.title} ✓` : view.title}
          </UiText>
          <UiText size="label" tone="textSecondary">
            {line}
          </UiText>
        </TapArea>
        <DragHandle title={view.title} testID={`card-drag-${id}`} {...drag} />
      </View>
    </SwipeRow>
  );
};
