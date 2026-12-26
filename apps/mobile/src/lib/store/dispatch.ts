import type { ApplyProblem, Command, ReadModel, RowChange } from '@tally/shared/commands';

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
import { showUndo } from './toast-store';

// dispatch: the single mutation point (state-model.md). Zod → describe → apply on SQLite in one
// transaction → store projection → "Undo" toast. A command that changed nothing ends after the apply.
// The screens never stay on rows older than SQLite's: a command made from those would write over newer.

const BEHIND = 'the screens show older rows until the app starts again';

/**
 * The store after a committed apply: the rows it touched, or all of them when that throws. False when
 * neither worked.
 */
const isShown = (
  { store, report }: DispatchDeps,
  model: ReadModel,
  changes: readonly RowChange[],
  { kind }: Command,
): boolean => {
  const follow = [
    () => {
      applyTouchedRows(store, model, changes);
    },
    () => {
      projectInto(store, model);
    },
  ];
  return follow.some((project) => {
    try {
      project();
      return true;
    } catch (error) {
      report(ERROR_KIND.LocalApply, `${kind} applied, not shown`, error);
      return false;
    }
  });
};

/** Told last, when the store has followed: a report that throws leaves it as it is. */
const reportProblem = (
  { report }: DispatchDeps,
  { kind }: Command,
  problem: ApplyProblem,
): void => {
  try {
    report(ERROR_KIND.Settled, kind, problem);
  } catch {
    // The report itself failed, so there is nothing left to tell it to; the command stays applied.
    return;
  }
};

type Run = {
  readonly command: Command;
  readonly options: DispatchOptions;
  /** Told when the command is written and the store could not follow. */
  readonly onBehind: () => void;
};

const run = (deps: DispatchDeps, { command, options, onBehind }: Run): DispatchResult => {
  const model = createSqliteReadModel(deps.db);
  // Describe and apply read each row once; the store then reads what was written afresh.
  const reads = readThrough(model);
  // Before apply: the toast names what is about to change.
  const message = toastMessageOf(command, reads, options);
  const result = applyLocally(deps.db, reads, command);
  if (!result.ok) return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
  const { changes, inverse, problem } = result;
  // It changed nothing: there is nothing to show or to undo.
  if (changes.length === 0) return { ok: true, inverse: null };
  // Applied from here on: a failure to show it is reported and does not change the answer.
  if (isShown(deps, model, changes, command)) {
    try {
      showUndo(deps.toasts, { inverse, message, onUndone: options.onUndone });
    } catch (error) {
      deps.report(ERROR_KIND.LocalApply, `${command.kind} applied, its toast not shown`, error);
    }
  } else {
    onBehind();
  }
  if (problem !== undefined) reportProblem(deps, command, problem);
  return { ok: true, inverse: inverse ?? null };
};

/**
 * The app's dispatch over one database and store. Never throws. Once the store is behind SQLite
 * it takes no command: the next start of the app reads every row again.
 */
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
    if (isBehind) return notApplied(BEHIND);
    try {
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
