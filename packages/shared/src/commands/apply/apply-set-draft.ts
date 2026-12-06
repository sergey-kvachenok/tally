import type { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { draftPatchOf, draftResult } from './draft-rows';

/** Values typed or spoken into the active row (local); only the given fields change. */
export const applySetDraft: Applier<typeof COMMAND_KIND.SetDraft> = (model, command, clock) =>
  draftResult(model, command, clock, draftPatchOf(command.payload));
