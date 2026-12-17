import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import { applyLogUiEvent } from './apply-log-ui-event';
import type { Applier } from './apply-result';
import { applyUpdateSettings } from './apply-update-settings';

/** Applier per implemented kind; the mapped type refuses a kind without one. */
export const APPLIERS: { readonly [K in ImplementedKind]: Applier<K> } = {
  [COMMAND_KIND.LogUiEvent]: applyLogUiEvent,
  [COMMAND_KIND.UpdateSettings]: applyUpdateSettings,
};
