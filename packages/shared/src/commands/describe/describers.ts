import { MESSAGE_KEY } from '../../i18n/keys';
import { FALLBACK_LOCALE } from '../../model/constants';
import type { ImplementedKind } from '../payloads';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { type Describer, say } from './description';

const M = MESSAGE_KEY;
const K = COMMAND_KIND;

/** describeCommand row per kind whose gesture has an «Отменить»: its toast is the one shown. */
export const DESCRIBERS: { readonly [Kind in ImplementedKind]?: Describer<Kind> } = {
  [K.UpdateSettings]: () => say(M.ToastUpdateSettings),
  [K.ResetCatalogExercise]: ({ payload: { exerciseSlug } }, model) => {
    const locale = model.getSettings(model.userId)?.locale ?? FALLBACK_LOCALE;
    const name = model.getCatalogEntry(exerciseSlug)?.names[locale];
    return name === undefined
      ? { ok: false, refusal: REFUSAL_REASON.CatalogExerciseNotFound }
      : say(M.ToastAsInCatalog, { name });
  },
};
