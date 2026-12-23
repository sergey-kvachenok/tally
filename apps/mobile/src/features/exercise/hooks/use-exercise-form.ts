import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import {
  addSet,
  editSet,
  removeSet,
  switchDistanceUnit,
  switchType,
  switchWeightUnit,
  withToggledCardioField,
} from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import {
  APP_ROUTES,
  type CardioField,
  type DistanceUnit,
  type ExerciseType,
  type SetValues,
  type WeightUnit,
} from '@tally/shared/model';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { takeFocusedField } from '@/components/ui';
import { listGroupOf, markExercise } from '@/features/library';
import { newUuid } from '@/lib/store/new-uuid';
import { showDone, showRefused } from '@/lib/store/show-message';
import { useDispatch } from '@/lib/store/use-dispatch';

import { type ExerciseDraft, isNamed, type OpenedForm, savedDraft } from '../lib/exercise-draft';

type FormState = {
  readonly draft: ExerciseDraft;
  /** Which set is open. */
  readonly openSet: number;
  /** The user decided how many sets there are: another type keeps them (requirements 4.6). */
  readonly keepsSetCount: boolean;
  /** The rest was emptied here: it is shown so, and stored as none of its own. */
  readonly isRestEmpty: boolean;
};
type Change = (state: FormState) => FormState;

const withDraft =
  (make: (draft: ExerciseDraft) => ExerciseDraft): Change =>
  (state) => ({ ...state, draft: make(state.draft) });

/** The form of one exercise: what it holds, its changes, and its one save. */
export const useExerciseForm = (given: OpenedForm) => {
  // What it was opened with: a change that comes from the server while it is open changes nothing here.
  const [opened] = useState(given);
  const [state, setState] = useState<FormState>({
    draft: opened.draft,
    openSet: 0,
    keepsSetCount: !opened.isNew,
    isRestEmpty: false,
  });
  // A save reads what the field it has just taken has changed, before the next render.
  const latest = useRef(state);
  const change = useCallback((make: Change) => {
    latest.current = make(latest.current);
    setState(latest.current);
  }, []);
  const edit = useCallback(
    (make: (draft: ExerciseDraft) => ExerciseDraft) => {
      change(withDraft(make));
    },
    [change],
  );

  const chooseType = (type: ExerciseType) => {
    change((now) =>
      now.draft.type === type
        ? now
        : { ...now, openSet: 0, draft: switchType(now.draft, type, now.keepsSetCount) },
    );
  };
  const chooseWeightUnit = (unit: WeightUnit) => {
    edit((draft) => switchWeightUnit(draft, unit, opened.defaults));
  };
  const chooseDistanceUnit = (unit: DistanceUnit) => {
    edit((draft) => switchDistanceUnit(draft, unit, opened.defaults));
  };
  /** What a set records; its numbers stay in the form, so a field taken back finds them. */
  const toggleField = (field: CardioField) => {
    const toggled = withToggledCardioField(latest.current.draft, field);
    if (toggled === null) showRefused({ key: MESSAGE_KEY.ToastLastField });
    else edit(() => toggled);
  };
  const changeRest = (restSec: number | null) => {
    change((now) => ({
      ...now,
      isRestEmpty: restSec === null,
      draft: { ...now.draft, restSec },
    }));
  };

  const openSet = useCallback(
    (index: number) => {
      change((now) => ({ ...now, openSet: index }));
    },
    [change],
  );
  const changeSet = useCallback(
    (index: number, values: Partial<SetValues>) => {
      edit((draft) => ({ ...draft, sets: [...editSet(draft.sets, index, values)] }));
    },
    [edit],
  );
  const addOneSet = useCallback(() => {
    change(({ draft, ...now }) => {
      const sets = [...addSet(draft.sets, newUuid())];
      return { ...now, keepsSetCount: true, openSet: sets.length - 1, draft: { ...draft, sets } };
    });
  }, [change]);
  const removeOneSet = useCallback(
    (index: number) => {
      change(({ draft, ...now }) => {
        const sets = [...removeSet(draft.sets, index)];
        const last = sets.length - 1;
        return {
          ...now,
          keepsSetCount: true,
          openSet: Math.min(now.openSet, last),
          draft: { ...draft, sets },
        };
      });
    },
    [change],
  );

  const dispatch = useDispatch();
  // One save for one form: a second fast tap comes before the form is gone.
  const isSaved = useRef(false);
  const save = () => {
    if (isSaved.current || !takeFocusedField() || !isNamed(latest.current.draft)) return;
    const payload = savedDraft(opened, latest.current.draft);
    const kind = opened.isNew ? COMMAND_KIND.CreateExercise : COMMAND_KIND.SaveExercise;
    const { ok } = dispatch({ kind, payload, source: COMMAND_SOURCE.Ui }, { undoable: false });
    if (!ok) {
      showRefused({ key: MESSAGE_KEY.ToastGestureFailed });
      return;
    }
    isSaved.current = true;
    const { id, name } = payload;
    markExercise(id);
    router.dismissTo(APP_ROUTES.libraryGroup(listGroupOf(payload)));
    showDone({
      key: opened.isNew ? MESSAGE_KEY.ToastExerciseCreated : MESSAGE_KEY.ToastExerciseSaved,
      params: { name },
    });
  };

  return {
    state,
    defaults: opened.defaults,
    isNew: opened.isNew,
    edit,
    chooseType,
    chooseWeightUnit,
    chooseDistanceUnit,
    toggleField,
    changeRest,
    sets: { openSet, changeSet, addSet: addOneSet, removeSet: removeOneSet },
    save,
  };
};
export type ExerciseFormModel = ReturnType<typeof useExerciseForm>;
