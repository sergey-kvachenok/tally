import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES } from '@tally/shared/model';
import { router } from 'expo-router';
import { useRef } from 'react';

import { dropFocusedField, takeFocusedField } from '@/components/ui';
import { listGroupOf, markAgain, markExercise } from '@/features/library';
import type { DispatchInput } from '@/lib/store/dispatch-types';
import { showDone, showRefused } from '@/lib/store/show-message';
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

/**
 * How the form of an exercise ends: its one save, or the reset of the user's edits. `draft` reads the
 * form as it is now, with what the field taken a moment ago has changed.
 */
export const useFormEnd = (opened: OpenedForm, draft: () => ExerciseDraft) => {
  const dispatch = useDispatch();
  const { origin } = opened;
  // One save or reset for one form: a second fast tap comes before the form is gone.
  const isDone = useRef(false);
  /** The form is gone: the list its exercise is in now is open, with the row marked. */
  const leave = (exercise: Pick<ExerciseDraft, 'type' | 'muscleGroup'>) => {
    isDone.current = true;
    markExercise(listedId(opened));
    router.dismissTo(APP_ROUTES.libraryGroup(listGroupOf(exercise)));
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
    leave(saved);
    showDone({
      key:
        origin.kind === 'new' ? MESSAGE_KEY.ToastExerciseCreated : MESSAGE_KEY.ToastExerciseSaved,
      params: { name: saved.name },
    });
  };

  /** «Сбросить свои правки» (requirements 4.7): what is typed in the form and not saved goes too. */
  const reset = () => {
    if (origin.kind !== 'catalog' || isDone.current) return;
    const id = origin.slug;
    const { ok } = dispatch(
      {
        kind: COMMAND_KIND.ResetCatalogExercise,
        payload: { exerciseSlug: id },
        source: COMMAND_SOURCE.Ui,
      },
      {
        onUndone: () => {
          markAgain(id);
          noteEditsRestored(id);
        },
      },
    );
    if (!ok) {
      showRefused({ key: MESSAGE_KEY.ToastGestureFailed });
      return;
    }
    dropFocusedField();
    leave(origin.catalog);
  };

  return {
    save,
    /** Null when there is nothing to reset. */
    reset: isEditedCatalog(opened) ? reset : null,
  };
};
