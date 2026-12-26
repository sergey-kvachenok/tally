import { COMMAND_KIND, type ImplementedKind } from '@tally/shared/commands';
import { listOf } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, isBlank } from '@tally/shared/model';
import { router } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Keyboard } from 'react-native';

import { dropFocusedField, takeFocusedField } from '@/components/ui';
import {
  groupsOf,
  type InArchive,
  listKeyIn,
  markAgain,
  markExercise,
  returnExercise,
  returnGroup,
  useGroups,
} from '@/features/library';
import type { DispatchInput } from '@/lib/store/dispatch-types';
import { newUuid } from '@/lib/store/new-uuid';
import { readNamedExercise } from '@/lib/store/selectors';
import { showDone } from '@/lib/store/show-message';
import { readAppState, readShownCatalog } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';

import {
  type ExerciseDraft,
  isEditedCatalog,
  listedId,
  type OpenedForm,
  placeOf,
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
  const groups = useGroups();
  const { origin } = opened;
  const id = listedId(opened);
  // One end for one form: a second fast tap comes before the form is gone.
  const isDone = useRef(false);
  const place = placeOf(opened);
  const endAt = useCallback((path: string) => {
    isDone.current = true;
    router.dismissTo(path);
  }, []);
  /** The form is gone: the list the exercise is in now is open; of a deleted one, the list it was in. */
  const leave = (isMarked: boolean) => {
    if (isMarked) markExercise(id);
    const listed = readAppState(
      (rows) =>
        listKeyIn(readShownCatalog() ?? [], rows, id) ?? listOf(groupsOf(rows), opened.draft).key,
    );
    endAt(APP_ROUTES.libraryGroup(listed));
  };
  const save = () => {
    if (isDone.current || !takeFocusedField() || isBlank(draft().name)) return;
    const saved = savedDraft(opened, draft());
    if (place !== null) {
      if (place.create(saved)) endAt(place.path);
      return;
    }
    // Each save is one kind's own shape; the union of them joins Dispatch's generic.
    const input = { ...saveOf(opened, saved) } as DispatchInput;
    if (!gesture(input, { undoable: false })) return;
    leave(true);
    showDone({
      key:
        origin.kind === 'new' ? MESSAGE_KEY.ToastExerciseCreated : MESSAGE_KEY.ToastExerciseSaved,
      params: { name: saved.name },
    });
  };
  /** «Возможно, это: …»: the exercise found instead of a new one. */
  const pickFound = useCallback(
    (foundId: string, name: string) => {
      if (isDone.current) return;
      if (place === null) {
        Keyboard.dismiss();
        // Its form takes the place of this one, so «back» does not return to the draft.
        router.replace(APP_ROUTES.exercise(foundId));
      } else if (place.put(foundId, name)) {
        dropFocusedField();
        endAt(place.path);
      }
    },
    [endAt, place],
  );

  const markAfterUndo = () => {
    markAgain(id);
  };
  /** A gesture that has an «Отменить»: what is typed in the form and not saved goes too. False: the form stays. */
  const run = <K extends ImplementedKind>(
    input: DispatchInput<K>,
    { isMarked, onUndone = markAfterUndo }: Ending,
  ): boolean => {
    if (isDone.current) return true;
    if (!gesture(input, { onUndone })) return false;
    dropFocusedField();
    leave(isMarked);
    return true;
  };

  const named = () => readAppState((state) => readNamedExercise(state, id));
  /** «Вернуть в библиотеку», or «Вернуть группу» when it is there with its group (requirements 4.9). */
  const bringBack = () => {
    if (inArchive === null) return;
    // What went back to the archive has no row to mark.
    const onUndone = () => undefined;
    if (inArchive.kind === 'group') {
      run(returnGroup(inArchive.group.key), { isMarked: false, onUndone });
    } else {
      run(returnExercise(named(), newUuid()), { isMarked: true, onUndone });
    }
  };
  /** «Удалить упражнение» (requirements 4.7), after its sheet. */
  const remove = (): boolean =>
    run({ kind: COMMAND_KIND.DeleteExercise, payload: { id } }, { isMarked: false });
  /** «Убрать в архив» (requirements 4.7, 4.9). */
  const archive = () => {
    const payload = { id: newUuid(), ...named(), editsId: newUuid() };
    run({ kind: COMMAND_KIND.ArchiveExercise, payload }, { isMarked: false });
  };
  // Null: the form has no such button.
  const none = { save, pickFound, bringBack, reset: null, archive: null, remove: null };
  if (inArchive !== null || origin.kind === 'new') return none;
  // One that could not be counted is as one of the history: the archive loses nothing (requirements 4.7).
  if (origin.kind === 'own')
    return { ...none, ...(origin.workouts === 0 ? { remove } : { archive }) };

  const exerciseSlug = origin.slug;
  /** «Сбросить свои правки» (requirements 4.7). */
  const reset = () => {
    run(
      { kind: COMMAND_KIND.ResetCatalogExercise, payload: { exerciseSlug } },
      {
        isMarked: true,
        onUndone: () => {
          markAfterUndo();
          noteEditsRestored(exerciseSlug);
        },
      },
    );
  };
  return { ...none, reset: isEditedCatalog(opened, groups) ? reset : null, archive };
};
