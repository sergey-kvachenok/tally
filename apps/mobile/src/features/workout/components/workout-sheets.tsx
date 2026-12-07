import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WEIGHT_UNIT } from '@tally/shared/model';
import { useCallback } from 'react';

import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { appStore } from '@/lib/store/app-store';
import { useAppStore } from '@/lib/store/use-app-store';

import type { ExerciseChoice } from '../actions/exercise-choice';
import {
  setUi,
  useWorkoutContext,
  useWorkoutUi,
  type WorkoutSheet,
} from '../hooks/workout-ui-store';
import { selectCardMeta, selectNoteText } from '../lib/feed-selectors';
import { cardTitle } from './card-title';
import { ExerciseSearchSheet } from './exercise-search-sheet';
import { MenuSheet } from './menu-sheet';
import { NoteSheet } from './note-sheet';

const titleOf = (cardId: string) => cardTitle(selectCardMeta(cardId)(appStore.getState()));

/** The sheet open over the feed: search, a card's or a row's menu, a note, the workout menu. */
export const WorkoutSheets = () => {
  const t = useMessages();
  const format = useFormatMessage();
  const { actions, ui } = useWorkoutContext();
  const sheet = useWorkoutUi((s) => s.sheet);
  const query = useWorkoutUi((s) => s.query);
  const unit = useAppStore((s) => s.workout?.displayUnit ?? WEIGHT_UNIT.Kg);
  const open = useCallback(
    (next: WorkoutSheet | null) => {
      setUi(ui, { sheet: next });
    },
    [ui],
  );
  const close = useCallback(() => {
    setUi(ui, { sheet: null, query: '' });
  }, [ui]);
  const choose = useCallback(
    (choice: ExerciseChoice) => {
      const current = ui.getState().sheet;
      close();
      if (current?.kind !== 'search') return;
      if (current.replaceCardId === null) actions.addExercise(choice);
      else actions.replace(current.replaceCardId, choice);
    },
    [ui, close, actions],
  );
  const other = unit === WEIGHT_UNIT.Kg ? WEIGHT_UNIT.Lb : WEIGHT_UNIT.Kg;
  switch (sheet?.kind) {
    case 'card': {
      const { cardId } = sheet;
      return (
        <MenuSheet
          title={titleOf(cardId)}
          testID="card-menu"
          onClose={close}
          items={[
            {
              key: 'replace',
              label: t(MESSAGE_KEY.Replace),
              onPress: () => {
                open({ kind: 'search', replaceCardId: cardId });
              },
            },
            { key: 'skip', label: t(MESSAGE_KEY.Skip), onPress: () => actions.skip(cardId) },
            {
              key: 'note',
              label: t(MESSAGE_KEY.Note),
              onPress: () => {
                open({ kind: 'note', cardId });
              },
            },
            {
              key: 'delete',
              label: t(MESSAGE_KEY.Delete),
              destructive: true,
              onPress: () => actions.remove(cardId),
            },
          ]}
        />
      );
    }
    case 'row': {
      const { cardId, setId } = sheet;
      const setNo = appStore.getState().setsById[setId]?.setNo ?? 0;
      return (
        <MenuSheet
          title={format({ key: MESSAGE_KEY.SetActions, params: { setNo } })}
          testID="row-menu"
          onClose={close}
          items={[
            {
              key: 'delete',
              label: t(MESSAGE_KEY.Delete),
              destructive: true,
              onPress: () => actions.deleteSet(cardId, setId),
            },
          ]}
        />
      );
    }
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
                open({ kind: 'search', replaceCardId: null });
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
      const { cardId } = sheet;
      return (
        <NoteSheet
          title={cardId === null ? t(MESSAGE_KEY.WorkoutNote) : titleOf(cardId)}
          text={selectNoteText(cardId)(appStore.getState())}
          placeholder={t(
            cardId === null ? MESSAGE_KEY.WorkoutNote : MESSAGE_KEY.CardNotePlaceholder,
          )}
          onClose={close}
          onSave={(next) => actions.saveNote(cardId, next)}
        />
      );
    }
    case 'search':
      return <ExerciseSearchSheet visible onClose={close} onChoose={choose} initialQuery={query} />;
    case undefined:
      return null;
  }
};
