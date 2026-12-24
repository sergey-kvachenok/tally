import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { listOf } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, groupFieldsOf } from '@tally/shared/model';
import { router } from 'expo-router';
import { useRef } from 'react';

import { dropFocusedField, takeFocusedField } from '@/components/ui';
import { groupsOf, type InArchive, listKeyIn, markAgain, markExercise } from '@/features/library';
import type { DispatchInput } from '@/lib/store/dispatch-types';
import { newUuid } from '@/lib/store/new-uuid';
import { showDone } from '@/lib/store/show-message';
import { readAppState, readShownCatalog } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';

import {
  type ExerciseDraft,
  isEditedCatalog,
  isNamed,
  listedId,
  type OpenedForm,
  savedDraft,
  saveOf,
} from '../lib/exercise-draft';
import { noteEditsRestored } from './exercise-ui-store';

/** What a gesture on the exercise of a form does besides its command. */
type Ending = {
  /** Its row is marked in the list that opens. */
  readonly isMarked: boolean;
  /** Once «Отменить» was applied. */
  readonly onUndone?: () => void;
};

const source = COMMAND_SOURCE.Ui;

/**
 * How the form of an exercise ends: its one save, the reset of the user's edits, or the exercise
 * leaving the library or coming back to it. `draft` reads the form as it is now, with what the field
 * taken a moment ago has changed.
 */
export const useFormEnd = (
  opened: OpenedForm,
  inArchive: InArchive | null,
  draft: () => ExerciseDraft,
) => {
  const gesture = useGesture();
  const { origin } = opened;
  const id = listedId(opened);
  // One end for one form: a second fast tap comes before the form is gone.
  const isDone = useRef(false);
  /** The form is gone: the list the exercise is in now is open; of a deleted one, the list it was in. */
  const leave = (isMarked: boolean) => {
    isDone.current = true;
    if (isMarked) markExercise(id);
    const listed = readAppState(
      (rows) =>
        listKeyIn(readShownCatalog() ?? [], rows, id) ?? listOf(groupsOf(rows), opened.draft).key,
    );
    router.dismissTo(APP_ROUTES.libraryGroup(listed));
  };
  const save = () => {
    if (isDone.current || !takeFocusedField() || !isNamed(draft())) return;
    const saved = savedDraft(opened, draft());
    // Each save is one kind's own shape; the union of them joins Dispatch's generic.
    const input = { ...saveOf(opened, saved), source } as DispatchInput;
    if (!gesture(input, { undoable: false })) return;
    leave(true);
    showDone({
      key:
        origin.kind === 'new' ? MESSAGE_KEY.ToastExerciseCreated : MESSAGE_KEY.ToastExerciseSaved,
      params: { name: saved.name },
    });
  };

  const markAfterUndo = () => {
    markAgain(id);
  };
  /** A gesture that has an «Отменить»: what is typed in the form and not saved goes too. False: the form stays. */
  const run = (input: DispatchInput, { isMarked, onUndone = markAfterUndo }: Ending): boolean => {
    if (isDone.current) return true;
    if (!gesture(input, { onUndone })) return false;
    dropFocusedField();
    leave(isMarked);
    return true;
  };

  /** «Вернуть в библиотеку», or «Вернуть группу» when it is there with its group (requirements 4.9). */
  const bringBack = () => {
    if (inArchive === null) return;
    // What went back to the archive has no row to mark.
    const onUndone = () => undefined;
    if (inArchive.kind === 'group') {
      const payload = groupFieldsOf(inArchive.group.key);
      run({ kind: COMMAND_KIND.UnarchiveGroup, payload, source }, { isMarked: false, onUndone });
      return;
    }
    const payload = { exerciseSlug: id };
    const input = { kind: COMMAND_KIND.UnarchiveCatalogExercise, payload, source };
    run(input, { isMarked: true, onUndone });
  };
  /** «Удалить упражнение» (requirements 4.7), after its sheet. */
  const remove = (): boolean =>
    run({ kind: COMMAND_KIND.DeleteExercise, payload: { id }, source }, { isMarked: false });
  // Null: the form has no such button.
  const none = { save, bringBack, reset: null, archive: null, remove: null };
  if (inArchive !== null || origin.kind === 'new') return none;
  if (origin.kind === 'own') return { ...none, remove };

  const exerciseSlug = origin.slug;
  /** «Сбросить свои правки» (requirements 4.7). */
  const reset = () => {
    run(
      { kind: COMMAND_KIND.ResetCatalogExercise, payload: { exerciseSlug }, source },
      {
        isMarked: true,
        onUndone: () => {
          markAfterUndo();
          noteEditsRestored(exerciseSlug);
        },
      },
    );
  };
  /** «Убрать в архив» (requirements 4.7, 4.9). */
  const archive = () => {
    const payload = { id: newUuid(), exerciseSlug };
    run({ kind: COMMAND_KIND.ArchiveCatalogExercise, payload, source }, { isMarked: false });
  };
  return { ...none, reset: isEditedCatalog(opened) ? reset : null, archive };
};
