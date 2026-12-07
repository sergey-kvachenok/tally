import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TYPE, WEIGHT_UNIT } from '@tally/shared/model';
import { memo, useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { TapArea, TextButton, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useAppStore, useAppStoreShallow } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { setUi, useWorkoutContext } from '../hooks/workout-ui-store';
import { selectCardMeta, selectNoteText } from '../lib/feed-selectors';
import { cardTitle } from './card-title';
import { SetRowSlot } from './set-row-slot';

const NO_IDS: readonly string[] = [];

/** The open card: name and "⋯", the column header (units written once), rows, "+ set", note. */
export const ExpandedCard = memo(function ExpandedCard({ cardId }: { readonly cardId: string }) {
  useRenderProbe(`ExpandedCard:${cardId}`);
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const { actions, ui } = useWorkoutContext();
  const meta = useAppStoreShallow(useMemo(() => selectCardMeta(cardId), [cardId]));
  const setIds = useAppStore((s) => s.setIdsByCard[cardId] ?? NO_IDS);
  const note = useAppStore(useMemo(() => selectNoteText(cardId), [cardId]));
  const openMenu = useCallback(() => {
    setUi(ui, { sheet: { kind: 'card', cardId } });
  }, [ui, cardId]);
  const openNote = useCallback(() => {
    setUi(ui, { sheet: { kind: 'note', cardId } });
  }, [ui, cardId]);
  const addSet = useCallback(() => actions.addSet(cardId), [actions, cardId]);
  const title = cardTitle(meta);
  const timed = meta?.type === EXERCISE_TYPE.Time;
  const unit = timed
    ? t(MESSAGE_KEY.ColumnTime)
    : t(meta?.unit === WEIGHT_UNIT.Lb ? MESSAGE_KEY.UnitLb : MESSAGE_KEY.UnitKg);
  const header = { flex: 1 } as const;
  return (
    <View
      testID={`card-${cardId}`}
      style={{
        backgroundColor: theme.colors.background,
        borderRadius: theme.radii.card,
        borderWidth: theme.layout.hairline,
        borderColor: theme.colors.line,
        padding: theme.spacing.sm,
        gap: theme.spacing.xs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <UiText size="title" weight="bold" style={{ flex: 1, paddingLeft: theme.spacing.xs }}>
          {title}
        </UiText>
        <TextButton
          label="⋯"
          glyph
          tone="text"
          testID={`card-menu-${cardId}`}
          accessibilityLabel={format({ key: MESSAGE_KEY.CardActions, params: { exercise: title } })}
          onPress={openMenu}
        />
      </View>
      <View
        style={{
          flexDirection: 'row',
          paddingRight: theme.layout.checkWidth,
          paddingLeft: theme.layout.setNumberWidth,
        }}
      >
        <UiText size="caption" weight="semiBold" tone="textSecondary" center style={header}>
          {unit}
        </UiText>
        <UiText size="caption" weight="semiBold" tone="textSecondary" center style={header}>
          {timed ? '' : t(MESSAGE_KEY.ColumnReps)}
        </UiText>
      </View>
      <View style={{ gap: theme.spacing.xs }}>
        {setIds.map((setId, index) => (
          <SetRowSlot key={setId} cardId={cardId} setId={setId} index={index} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TextButton label={t(MESSAGE_KEY.AddSet)} testID={`add-set-${cardId}`} onPress={addSet} />
        {note === '' ? null : (
          <TapArea
            testID={`card-note-${cardId}`}
            accessibilityLabel={t(MESSAGE_KEY.Note)}
            onPress={openNote}
            style={{ flex: 1 }}
          >
            <UiText size="caption" tone="textSecondary" lines={2}>
              {note}
            </UiText>
          </TapArea>
        )}
      </View>
    </View>
  );
});
