import { groupOf, listAfterReturn, WITHOUT_GROUP_LIST } from '../../exercise/groups';
import { groupName } from '../../i18n/group-names';
import { MESSAGE_KEY } from '../../i18n/keys';
import { FALLBACK_LOCALE, type Locale } from '../../model/constants';
import { knownGroups } from '../apply/known-groups';
import { libraryExerciseOf } from '../apply/library-exercise-of';
import type { ReadModel } from '../apply/read-model';
import type { ImplementedKind } from '../payloads';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { type Describer, say } from './description';

const localeOf = (model: ReadModel): Locale => model.getSettings()?.locale ?? FALLBACK_LOCALE;

const M = MESSAGE_KEY;
const K = COMMAND_KIND;

/**
 * describeCommand row per kind whose gesture has an «Отменить»: its toast is the one shown. ArchiveGroup
 * has none: its toast says how many exercises the library lists in the group, so the gesture gives it
 * (groupArchivedMessage).
 */
export const DESCRIBERS: { readonly [Kind in ImplementedKind]?: Describer<Kind> } = {
  [K.UpdateSettings]: () => say(M.ToastUpdateSettings),
  [K.ResetCatalogExercise]: ({ payload: { exerciseSlug } }, model) => {
    const name = model.getCatalogEntry(exerciseSlug)?.names[localeOf(model)];
    return name === undefined
      ? { ok: false, refusal: REFUSAL_REASON.CatalogExerciseNotFound }
      : say(M.ToastAsInCatalog, { name });
  },
  [K.DeleteExercise]: ({ payload: { id } }, model) => {
    const exercise = model.getExercise(id);
    return exercise === null
      ? { ok: false, refusal: REFUSAL_REASON.ExerciseNotFound }
      : say(M.ToastExerciseDeleted, { name: exercise.name });
  },
  [K.ArchiveExercise]: ({ payload }, model) => {
    const found = libraryExerciseOf(model, payload, localeOf(model));
    return found.ok ? say(M.ToastExerciseArchived, { name: found.exercise.name }) : found;
  },
  [K.UnarchiveExercise]: ({ payload }, model) => {
    const found = libraryExerciseOf(model, payload, localeOf(model));
    if (!found.ok) return found;
    const list = listAfterReturn(found.list);
    const group = list === WITHOUT_GROUP_LIST ? { key: M.GroupNotChosen } : groupName(list);
    return say(M.ToastExerciseReturned, { name: found.exercise.name, group });
  },
  [K.CancelWorkout]: () => say(M.ToastWorkoutCancelled),
  [K.DeleteWorkoutSet]: () => say(M.ToastSetDeleted),
  [K.UnarchiveGroup]: ({ payload }, model) => {
    const group = groupOf(knownGroups(model), payload);
    return group === null
      ? { ok: false, refusal: REFUSAL_REASON.GroupNotFound }
      : say(M.ToastGroupReturned, { name: groupName(group) });
  },
};
