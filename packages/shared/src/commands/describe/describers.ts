import { MESSAGE_KEY } from '../../i18n/keys';
import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import { type Describer, say } from './description';

const M = MESSAGE_KEY;
const K = COMMAND_KIND;

/** describeCommand row per kind whose gesture has an «Отменить»: its toast is the one shown. */
export const DESCRIBERS: { readonly [Kind in ImplementedKind]?: Describer<Kind> } = {
  [K.UpdateSettings]: () => say(M.ToastUpdateSettings),
};
