import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WEIGHT_UNIT, type Workout } from '@tally/shared/model';

import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

import type { WorkoutActions } from '../actions/workout-actions';
import type { WorkoutSheet } from '../hooks/use-workout-ui';
import type { FeedView } from '../lib/feed-view';
import { ExerciseSearchSheet } from './exercise-search-sheet';
import type { FeedUi } from './feed-ui';
import { MenuSheet } from './menu-sheet';
import { NoteSheet } from './note-sheet';

type Props = {
  readonly sheet: WorkoutSheet | null;
  readonly feed: FeedView;
  readonly workout: Workout;
  readonly ui: FeedUi;
  readonly actions: WorkoutActions;
  readonly open: (sheet: WorkoutSheet | null) => void;
  readonly initialQuery?: string;
};

/** The sheet open over the feed: search, a card's or a row's menu, a note, the workout menu. */
export const WorkoutSheets = ({ sheet, feed, workout, ui, actions, open, initialQuery }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const close = () => {
    open(null);
  };
  const other = workout.displayUnit === WEIGHT_UNIT.Kg ? WEIGHT_UNIT.Lb : WEIGHT_UNIT.Kg;
  switch (sheet?.kind) {
    case 'card':
      return (
        <MenuSheet
          title={sheet.card.title}
          testID="card-menu"
          onClose={close}
          items={[
            {
              key: 'replace',
              label: t(MESSAGE_KEY.Replace),
              onPress: () => {
                open({ kind: 'search', replace: sheet.card });
              },
            },
            {
              key: 'skip',
              label: t(MESSAGE_KEY.Skip),
              onPress: () => {
                ui.skip(sheet.card.card.id);
              },
            },
            {
              key: 'note',
              label: t(MESSAGE_KEY.Note),
              onPress: () => {
                open({ kind: 'note', cardId: sheet.card.card.id });
              },
            },
            {
              key: 'delete',
              label: t(MESSAGE_KEY.Delete),
              destructive: true,
              onPress: () => actions.remove(sheet.card),
            },
          ]}
        />
      );
    case 'row':
      return (
        <MenuSheet
          title={format({ key: MESSAGE_KEY.SetActions, params: { setNo: sheet.set.setNo } })}
          testID="row-menu"
          onClose={close}
          items={[
            {
              key: 'delete',
              label: t(MESSAGE_KEY.Delete),
              destructive: true,
              onPress: () => actions.deleteSet(sheet.card, sheet.set),
            },
          ]}
        />
      );
    case 'workout':
      return (
        <MenuSheet
          title={t(MESSAGE_KEY.WorkoutMenu)}
          testID="workout-menu-sheet"
          onClose={close}
          items={[
            {
              key: 'add',
              label: t(MESSAGE_KEY.AddExercise),
              onPress: () => {
                open({ kind: 'search', replace: null });
              },
            },
            {
              key: 'unit',
              label: format({
                key: MESSAGE_KEY.WorkoutShowUnit,
                params: {
                  unit: { key: other === WEIGHT_UNIT.Kg ? MESSAGE_KEY.UnitKg : MESSAGE_KEY.UnitLb },
                },
              }),
              onPress: () => actions.setWorkoutUnit(other),
            },
            {
              key: 'note',
              label: t(MESSAGE_KEY.WorkoutNote),
              onPress: () => {
                open({ kind: 'note', cardId: null });
              },
            },
          ]}
        />
      );
    case 'note': {
      const card = feed.cards.find((c) => c.card.id === sheet.cardId) ?? null;
      const text = (sheet.cardId === null ? feed.workoutNote : card?.note)?.text ?? '';
      return (
        <NoteSheet
          title={card?.title ?? t(MESSAGE_KEY.WorkoutNote)}
          text={text}
          placeholder={t(
            sheet.cardId === null ? MESSAGE_KEY.WorkoutNote : MESSAGE_KEY.CardNotePlaceholder,
          )}
          onClose={close}
          onSave={(next) => actions.saveNote(sheet.cardId, next)}
        />
      );
    }
    case 'search':
      return (
        <ExerciseSearchSheet
          visible
          onClose={close}
          {...(initialQuery === undefined ? {} : { initialQuery })}
          onChoose={(choice) => {
            close();
            if (sheet.replace === null) actions.addExercise(choice);
            else actions.replace(sheet.replace, choice);
          }}
        />
      );
    case undefined:
      return null;
  }
};
