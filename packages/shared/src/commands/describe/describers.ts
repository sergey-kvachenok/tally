import { MESSAGE_KEY } from '../../i18n/keys';
import { catalogFields, exerciseAsEdited } from '../../exercise/catalog-edits';
import { FALLBACK_LOCALE, type Locale } from '../../model/constants';
import type { ReadModel } from '../apply/read-model';
import type { ImplementedKind } from '../payloads';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { type Describer, say } from './description';

const localeOf = (model: ReadModel): Locale =>
  model.getSettings(model.userId)?.locale ?? FALLBACK_LOCALE;

const M = MESSAGE_KEY;
const K = COMMAND_KIND;

/** describeCommand row per kind whose gesture has an «Отменить»: its toast is the one shown. */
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
  // Under the name the user sees: their own, when they gave it one.
  [K.ArchiveCatalogExercise]: ({ payload: { exerciseSlug } }, model) => {
    const entry = model.getCatalogEntry(exerciseSlug);
    if (entry === null) return { ok: false, refusal: REFUSAL_REASON.CatalogExerciseNotFound };
    const catalog = catalogFields(entry, localeOf(model));
    const edits = model.getExerciseEdits(exerciseSlug) ?? undefined;
    return say(M.ToastExerciseArchived, { name: exerciseAsEdited(catalog, edits).name });
  },
};
