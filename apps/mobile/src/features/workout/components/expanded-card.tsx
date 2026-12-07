import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TYPE, WEIGHT_UNIT, type WorkoutDraft } from '@tally/shared/model';
import { View } from 'react-native';

import { TapArea, TextButton, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { CardView } from '../lib/feed-view';
import type { FeedUi } from './feed-ui';
import { SetRows } from './set-rows';

type Props = { readonly view: CardView; readonly draft: WorkoutDraft | null; readonly ui: FeedUi };

/** The open card: name and "⋯", the column header (units written once), rows, "+ set", note. */
export const ExpandedCard = ({ view, draft, ui }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const timed = view.type === EXERCISE_TYPE.Time;
  const unit = timed
    ? t(MESSAGE_KEY.ColumnTime)
    : t(view.unit === WEIGHT_UNIT.Kg ? MESSAGE_KEY.UnitKg : MESSAGE_KEY.UnitLb);
  const id = view.card.id;
  return (
    <View
      testID={`card-${id}`}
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
          {view.title}
        </UiText>
        <TextButton
          label="⋯"
          glyph
          tone="text"
          testID={`card-menu-${id}`}
          accessibilityLabel={format({
            key: MESSAGE_KEY.CardActions,
            params: { exercise: view.title },
          })}
          onPress={() => {
            ui.openCardMenu(view);
          }}
        />
      </View>
      <View
        style={{
          flexDirection: 'row',
          paddingRight: theme.layout.checkWidth,
          paddingLeft: theme.layout.setNumberWidth,
        }}
      >
        <UiText size="caption" weight="semiBold" tone="textSecondary" center style={{ flex: 1 }}>
          {unit}
        </UiText>
        <UiText size="caption" weight="semiBold" tone="textSecondary" center style={{ flex: 1 }}>
          {timed ? '' : t(MESSAGE_KEY.ColumnReps)}
        </UiText>
      </View>
      <SetRows view={view} draft={draft} ui={ui} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TextButton
          label={t(MESSAGE_KEY.AddSet)}
          testID={`add-set-${id}`}
          onPress={() => ui.actions.addSet(view)}
        />
        {view.note === null ? null : (
          <TapArea
            testID={`card-note-${id}`}
            accessibilityLabel={t(MESSAGE_KEY.Note)}
            onPress={() => {
              ui.openNote(id);
            }}
            style={{ flex: 1 }}
          >
            <UiText size="caption" tone="textSecondary" lines={2}>
              {view.note.text}
            </UiText>
          </TapArea>
        )}
      </View>
    </View>
  );
};
