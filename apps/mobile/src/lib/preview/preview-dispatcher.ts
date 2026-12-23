import { type MemoryModel, TEST_ID } from '@tally/shared/testing';

import type { AppStore } from '../store/app-store';
import { buildCommand } from '../store/build-command';
import { type Dispatch, DISPATCH_FAILURE } from '../store/dispatch-types';
import { newUuid } from '../store/new-uuid';
import { applyTouchedRows } from '../store/store-writes';

/** The dispatch of a preview: the shared applier over the fixture's memory model; nothing is queued. */
export const createPreviewDispatcher =
  (model: MemoryModel, store: AppStore): Dispatch =>
  (input) => {
    const clock = () => new Date();
    const parsed = buildCommand({ clock, newId: newUuid, deviceId: TEST_ID.Device }, input);
    if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
    const result = model.execute(parsed.command, clock);
    if (!result.ok) {
      return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
    }
    applyTouchedRows(store, model, result.changes);
    return { ok: true, command: parsed.command, inverse: result.inverse ?? null };
  };
