import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TYPE, SET_STATUS, SET_TYPE } from '@tally/shared/model';
import { memo, useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { CheckMark, SwipeRow, TapArea, UiText } from '@/components/ui';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useAppStore, useAppStoreShallow } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { SWIPE_AUTO_CLOSE_MS, SWIPE_OPEN_DP } from '../constants';
import { setUi, useWorkoutContext } from '../hooks/workout-ui-store';
import { selectCardMeta, selectPlaceholder } from '../lib/feed-selectors';
import { formatNumber, rowColumns } from '../lib/format-value';
import { FadeIn } from './fade-in';
import { SetNumber } from './set-number';

type Props = { readonly cardId: string; readonly setId: string; readonly testID: string };

/** A row that is not active: pending (grey placeholders), done (fact, mark, RPE), not done. */
export const SetRow = memo(function SetRow({ cardId, setId, testID }: Props) {
  useRenderProbe(`SetRow:${setId}`);
  const { theme } = useTheme();
  const t = useMessages();
  const { actions, ui } = useWorkoutContext();
  const set = useAppStore((s) => s.setsById[setId]);
  const meta = useAppStoreShallow(useMemo(() => selectCardMeta(cardId), [cardId]));
  const placeholder = useAppStoreShallow(
    useMemo(() => selectPlaceholder(cardId, setId), [cardId, setId]),
  );
  const activate = useCallback(() => actions.activate({ cardId, setId }), [actions, cardId, setId]);
  const remove = useCallback(() => actions.deleteSet(cardId, setId), [actions, cardId, setId]);
  const menu = useCallback(() => {
    setUi(ui, { sheet: { kind: 'row', cardId, setId } });
  }, [ui, cardId, setId]);
  const rpe = useCallback(() => {
    ui.setState((s) => ({ rpeFor: s.rpeFor === setId ? null : setId }));
  }, [ui, setId]);
  if (set === undefined || meta === null) return null;
  const done = set.status === SET_STATUS.Done;
  const notDone = set.status === SET_STATUS.NotDone;
  const locale = detectLocale();
  const [first, second] = rowColumns(
    locale,
    done ? set : placeholder,
    meta.unit,
    meta.type === EXERCISE_TYPE.Time,
  );
  const tone = done && set.setType !== SET_TYPE.Warmup ? 'text' : 'textSecondary';
  const status = done ? t(MESSAGE_KEY.SetDone) : notDone ? t(MESSAGE_KEY.SetNotDone) : '';
  const cell = (text: string) => (
    <UiText
      size="title"
      weight={done ? 'semiBold' : 'medium'}
      tone={tone}
      strike={notDone}
      center
      style={{ flex: 1 }}
    >
      {text}
    </UiText>
  );
  return (
    <SwipeRow
      actionLabel={t(MESSAGE_KEY.Delete)}
      onAction={remove}
      testID={`${testID}-swipe`}
      autoCloseMs={SWIPE_AUTO_CLOSE_MS}
      openDistance={SWIPE_OPEN_DP}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: theme.layout.rowHeight,
          backgroundColor: theme.colors.background,
        }}
      >
        <SetNumber cardId={cardId} setId={setId} testID={`${testID}-number`} />
        <TapArea
          testID={testID}
          accessibilityLabel={`${first} ${second} ${status}`.trim()}
          onPress={activate}
          onLongPress={menu}
          style={{ flex: 1 }}
        >
          <FadeIn when={done}>
            {cell(first)}
            {cell(second)}
          </FadeIn>
        </TapArea>
        <View style={{ width: theme.layout.checkWidth, alignItems: 'center' }}>
          {done ? (
            <TapArea
              testID={`${testID}-rpe`}
              accessibilityLabel={t(MESSAGE_KEY.SetRpe)}
              onPress={rpe}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}
            >
              <CheckMark small color={theme.colors.textSecondary} />
              <UiText size="caption" weight="semiBold" tone="textSecondary">
                {set.rpe === null ? t(MESSAGE_KEY.SetRpe) : formatNumber(locale, set.rpe)}
              </UiText>
            </TapArea>
          ) : null}
        </View>
      </View>
    </SwipeRow>
  );
});
