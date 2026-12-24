import { catalogFields, exerciseAsEdited } from '../../exercise/catalog-edits';
import { groupOf, listOf, WITHOUT_GROUP_LIST } from '../../exercise/groups';
import { groupName } from '../../i18n/group-names';
import { MESSAGE_KEY } from '../../i18n/keys';
import { FALLBACK_LOCALE, type Locale } from '../../model/constants';
import type { ExerciseFields } from '../../model/exercise';
import { knownGroups } from '../apply/known-groups';
import type { ReadModel } from '../apply/read-model';
import type { ImplementedKind } from '../payloads';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { type Describer, say } from './description';

const localeOf = (model: ReadModel): Locale =>
  model.getSettings(model.userId)?.locale ?? FALLBACK_LOCALE;

/** A catalog exercise as the user sees it, under their own name when they gave it one; null: there is none. */
const shownExercise = (model: ReadModel, exerciseSlug: string): ExerciseFields | null => {
  const entry = model.getCatalogEntry(exerciseSlug);
  if (entry === null) return null;
  const edits = model.getExerciseEdits(exerciseSlug) ?? undefined;
  return exerciseAsEdited(catalogFields(entry, localeOf(model)), edits);
};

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
  [K.ArchiveCatalogExercise]: ({ payload: { exerciseSlug } }, model) => {
    const exercise = shownExercise(model, exerciseSlug);
    return exercise === null
      ? { ok: false, refusal: REFUSAL_REASON.CatalogExerciseNotFound }
      : say(M.ToastExerciseArchived, { name: exercise.name });
  },
  // Where it comes back to: not to a group that is in the archive (requirements 4.9).
  [K.UnarchiveCatalogExercise]: ({ payload: { exerciseSlug } }, model) => {
    const exercise = shownExercise(model, exerciseSlug);
    if (exercise === null) return { ok: false, refusal: REFUSAL_REASON.CatalogExerciseNotFound };
    const list = listOf(knownGroups(model), exercise);
    const isWithoutGroup = list.isArchived || list === WITHOUT_GROUP_LIST;
    const group = isWithoutGroup ? { key: M.GroupNotChosen } : groupName(list);
    return say(M.ToastExerciseReturned, { name: exercise.name, group });
  },
  [K.UnarchiveGroup]: ({ payload }, model) => {
    const group = groupOf(knownGroups(model), payload);
    return group === null
      ? { ok: false, refusal: REFUSAL_REASON.GroupNotFound }
      : say(M.ToastGroupReturned, { name: groupName(group) });
  },
};
