import type { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { draftResult } from './draft-rows';

/** "Next", tap on a row (local): the active row moves; no inverse, a draft is not data. */
export const applyActivateRow: Applier<typeof COMMAND_KIND.ActivateRow> = (model, command, clock) =>
  draftResult(model, command, clock, {});
