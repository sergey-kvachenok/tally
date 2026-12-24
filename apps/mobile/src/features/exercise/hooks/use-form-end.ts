import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { listOf } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, type GroupFields, NO_GROUP } from '@tally/shared/model';
import { router } from 'expo-router';
import { useRef } from 'react';

import { dropFocusedField, takeFocusedField } from '@/components/ui';
import { groupsOf, markAgain, markExercise } from '@/features/library';
import type { DispatchInput } from '@/lib/store/dispatch-types';
import { newUuid } from '@/lib/store/new-uuid';
import { showDone, showRefused } from '@/lib/store/show-message';
import { readAppState } from '@/lib/store/use-app-store';
import { useDispatch } from '@/lib/store/use-dispatch';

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
  /** The exercise whose list opens. */
  readonly listed: GroupFields & Pick<ExerciseDraft, 'type'>;
  /** Its row is still there, so it is marked. */
  readonly isKept: boolean;
  /** Once «Отменить» was applied. */
  readonly onUndone?: () => void;
};

/**
 * How the form of an exercise ends: its one save, the reset of the user's edits, or the exercise
 * leaving the library. `draft` reads the form as it is now, with what the field taken a moment ago has
 * changed.
 */
export const useFormEnd = (opened: OpenedForm, draft: () => ExerciseDraft) => {
  const dispatch = useDispatch();
  const { origin } = opened;
  // One end for one form: a second fast tap comes before the form is gone.
  const isDone = useRef(false);
  /** The form is gone: the list its exercise is in is open. */
  const leave = ({ listed, isKept }: Ending) => {
    isDone.current = true;
    if (isKept) markExercise(listedId(opened));
    router.dismissTo(APP_ROUTES.libraryGroup(listOf(readAppState(groupsOf), listed).key));
  };
  const save = () => {
    if (isDone.current || !takeFocusedField() || !isNamed(draft())) return;
    const saved = savedDraft(opened, draft());
    // Each save is one kind's own shape; the union of them joins Dispatch's generic.
    const input = { ...saveOf(opened, saved), source: COMMAND_SOURCE.Ui } as DispatchInput;
    const { ok } = dispatch(input, { undoable: false });
    if (!ok) {
      showRefused({ key: MESSAGE_KEY.ToastGestureFailed });
      return;
    }
    leave({ listed: saved, isKept: true });
    showDone({
      key:
        origin.kind === 'new' ? MESSAGE_KEY.ToastExerciseCreated : MESSAGE_KEY.ToastExerciseSaved,
      params: { name: saved.name },
    });
  };

  /** A gesture that has an «Отменить»: what is typed in the form and not saved goes too. False: the form stays. */
  const run = (input: DispatchInput, ending: Ending): boolean => {
    if (isDone.current) return true;
    const id = listedId(opened);
    const { ok } = dispatch(input, {
      onUndone: () => {
        markAgain(id);
        ending.onUndone?.();
      },
    });
    if (!ok) {
      showRefused({ key: MESSAGE_KEY.ToastGestureFailed });
      return false;
    }
    dropFocusedField();
    leave(ending);
    return true;
  };

  const source = COMMAND_SOURCE.Ui;
  /** The form as it was opened: a type or a group chosen in it and not saved is not the exercise's. */
  const gone: Ending = { listed: opened.draft, isKept: false };
  /** «Удалить упражнение» (requirements 4.7), after its sheet. */
  const remove = (): boolean =>
    run({ kind: COMMAND_KIND.DeleteExercise, payload: { id: opened.draft.id }, source }, gone);
  if (origin.kind !== 'catalog') {
    return { save, reset: null, archive: null, remove: origin.kind === 'own' ? remove : null };
  }

  const exerciseSlug = origin.slug;
  /** «Сбросить свои правки» (requirements 4.7). */
  const reset = () => {
    run(
      { kind: COMMAND_KIND.ResetCatalogExercise, payload: { exerciseSlug }, source },
      {
        listed: origin.isCatalogGroupArchived ? { ...origin.catalog, ...NO_GROUP } : origin.catalog,
        isKept: true,
        onUndone: () => {
          noteEditsRestored(exerciseSlug);
        },
      },
    );
  };
  /** «Убрать в архив» (requirements 4.7, 4.9). */
  const archive = () => {
    const payload = { id: newUuid(), exerciseSlug };
    run({ kind: COMMAND_KIND.ArchiveCatalogExercise, payload, source }, gone);
  };
  // Null: the form has no such button.
  return { save, reset: isEditedCatalog(opened) ? reset : null, archive, remove: null };
};
