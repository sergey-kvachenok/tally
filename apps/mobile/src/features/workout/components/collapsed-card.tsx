import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TYPE } from '@tally/shared/model';
import { memo, useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { CheckMark, SwipeRow, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useAppStoreShallow } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { SWIPE_AUTO_CLOSE_MS, SWIPE_OPEN_DP } from '../constants';
import { setUi, useWorkoutContext } from '../hooks/workout-ui-store';
import { selectCardMeta, selectCardSummary } from '../lib/feed-selectors';
import { cardSummaryRef } from '../lib/format-value';
import { cardTitle } from './card-title';
import { DragHandle } from './drag-handle';

/** A folded card: name and the "3 подхода · 100 кг" line (3 sets · 100 kg); tap opens, swipe left offers "Skip". */
export const CollapsedCard = memo(function CollapsedCard({ cardId }: { readonly cardId: string }) {
  useRenderProbe(`CollapsedCard:${cardId}`);
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const { actions, ui } = useWorkoutContext();
  const meta = useAppStoreShallow(useMemo(() => selectCardMeta(cardId), [cardId]));
  const summary = useAppStoreShallow(useMemo(() => selectCardSummary(cardId), [cardId]));
  const open = useCallback(() => {
    setUi(ui, { expandedCardId: cardId });
  }, [ui, cardId]);
  const menu = useCallback(() => {
    setUi(ui, { sheet: { kind: 'card', cardId } });
  }, [ui, cardId]);
  const skip = useCallback(() => actions.skip(cardId), [actions, cardId]);
  if (meta === null) return null;
  const title = cardTitle(meta);
  const line = format(
    cardSummaryRef(detectLocale(), summary, meta.unit, meta.type === EXERCISE_TYPE.Time),
  );
  return (
    <SwipeRow
      actionLabel={t(MESSAGE_KEY.Skip)}
      onAction={skip}
      testID={`card-swipe-${cardId}`}
      autoCloseMs={SWIPE_AUTO_CLOSE_MS}
      openDistance={SWIPE_OPEN_DP}
    >
      <View
        testID={`card-${cardId}`}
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
          testID={`card-open-${cardId}`}
          accessibilityLabel={`${title}, ${line}`}
          onPress={open}
          onLongPress={menu}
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
            style={{ flexShrink: 1 }}
          >
            {title}
          </UiText>
          {summary.done ? <CheckMark small color={theme.colors.textSecondary} /> : null}
          <View style={{ flex: 1 }} />
          <UiText size="label" tone="textSecondary" lines={1}>
            {line}
          </UiText>
        </TapArea>
        <DragHandle cardId={cardId} title={title} />
      </View>
    </SwipeRow>
  );
});
