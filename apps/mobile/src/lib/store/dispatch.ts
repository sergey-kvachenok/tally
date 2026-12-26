import type { Command, ReadModel, RowChange } from '@tally/shared/commands';

import { applyLocally } from '../db/apply-locally';
import { readThrough } from '../db/read-through';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { ERROR_KIND } from '../errors/constants';
import { errorDetail } from '../errors/error-detail';
import { buildCommand } from './build-command';
import {
  type Dispatch,
  DISPATCH_FAILURE,
  type DispatchDeps,
  type DispatchOptions,
  type DispatchResult,
} from './dispatch-types';
import { applyTouchedRows, projectInto } from './store-writes';
import { toastMessageOf } from './toast-message';
import { showUndo, type Undoable } from './toast-store';

// dispatch: the single mutation point (state-model.md). Zod → describe → apply on SQLite in one
// transaction → store projection → "Undo" toast. A command that changed nothing ends after the apply.
// The screens never stay on rows older than SQLite's: a command made from those would write over newer.

const BEHIND = 'the screens showed older rows';

/** The store's projection and the toast after a committed apply. */
const showApplied = (
  { store, toasts }: DispatchDeps,
  model: ReadModel,
  changes: readonly RowChange[],
  undoable: Undoable,
): void => {
  applyTouchedRows(store, model, changes);
  showUndo(toasts, undoable);
};

/** Whether the store shows what SQLite holds, after a point update that failed. */
const isCaughtUp = ({ store }: DispatchDeps, model: ReadModel): boolean => {
  try {
    projectInto(store, model);
    return true;
  } catch {
    // The failure of the point update is reported; the next command tries again and reports this one.
    return false;
  }
};

type Run = {
  readonly command: Command;
  readonly options: DispatchOptions;
  /** Told when the command is written and the store could not follow. */
  readonly onBehind: () => void;
};

const run = (deps: DispatchDeps, { command, options, onBehind }: Run): DispatchResult => {
  const model = createSqliteReadModel(deps.db, deps.userId);
  // Describe and apply read each row once; the store then reads what was written afresh.
  const reads = readThrough(model);
  // Before apply: the toast names what is about to change.
  const message = toastMessageOf(command, reads, options);
  const result = applyLocally(deps.db, reads, command, deps.clock);
  if (!result.ok) return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
  const { changes, inverse } = result;
  // It changed nothing: there is nothing to show or to undo.
  if (changes.length === 0) return { ok: true, inverse: null };
  // Applied from here on: a failure to show it is reported and does not change the answer.
  try {
    showApplied(deps, model, changes, { inverse, message, onUndone: options.onUndone });
  } catch (error) {
    deps.report(ERROR_KIND.LocalApply, `${command.kind} applied, not shown`, error);
    if (!isCaughtUp(deps, model)) onBehind();
  }
  return { ok: true, inverse: inverse ?? null };
};

/** The app's dispatch over one database, store and owner. Never throws. */
export const createDispatcher = (deps: DispatchDeps): Dispatch => {
  let isBehind = false;
  const onBehind = () => {
    isBehind = true;
  };
  return (input, options = {}) => {
    const notApplied = (detail: string): DispatchResult => ({
      ok: false,
      reason: DISPATCH_FAILURE.LocalApplyFailed,
      detail: `${input.kind}: ${detail}`,
    });
    try {
      if (isBehind) {
        projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId));
        isBehind = false;
        // The user made this one from what the screen showed until now.
        return notApplied(BEHIND);
      }
      const parsed = buildCommand(deps, input);
      if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
      return run(deps, { command: parsed.command, options, onBehind });
    } catch (error) {
      // Thrown before or inside applyLocally, which rolled back: nothing was written.
      deps.report(ERROR_KIND.LocalApply, `${input.kind} not applied`, error);
      return notApplied(errorDetail(error));
    }
  };
};
