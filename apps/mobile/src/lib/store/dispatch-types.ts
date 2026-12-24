import type {
  Clock,
  Command,
  CommandSource,
  ImplementedKind,
  InverseCommand,
  ParseIssue,
  PayloadOf,
  RefusalReason,
} from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';

import type { LocalDb } from '../db/local-db';
import type { ReportSyncError } from '../sync/report-sync-error';
import type { AppStore } from './app-store';
import type { ToastStore } from './toast-store';

/**
 * What a payload builder gets: the dispatch id source and the wall clock's time, for a time that is a
 * fact. It is not the command's clientTs, which only orders (db/client-ts.ts).
 */
type PayloadContext = { readonly newId: () => string; readonly now: string };

/** A payload, or a builder for payloads that need new entity ids or the current time. */
type PayloadInput<K extends ImplementedKind> =
  PayloadOf<K> | ((context: PayloadContext) => PayloadOf<K>);

export type DispatchInput<K extends ImplementedKind = ImplementedKind> = {
  readonly kind: K;
  readonly payload: PayloadInput<K>;
  readonly source: CommandSource;
};

/** Any one kind's input (a distributive union): lists of inputs for dispatchGroup. */
export type AnyDispatchInput = { [K in ImplementedKind]: DispatchInput<K> }[ImplementedKind];

export type DispatchOptions = {
  /**
   * false shows no "Undo" toast: for the toast's own inverse, and for a change the user undoes by
   * choosing again (a setting).
   */
  readonly undoable?: boolean;
  /**
   * What the toast says, when only the screen knows it: how many exercises it lists in a group. Without
   * it the toast says what describeCommand does.
   */
  readonly message?: MessageRef;
  /** What the screen does once the toast's "Undo" was applied. */
  readonly onUndone?: () => void;
};

export const DISPATCH_FAILURE = {
  Invalid: 'invalid',
  Refused: 'refused',
  NotReady: 'not_ready',
  /** The local apply threw (SQLite, a bug): nothing was written; reported, never thrown. */
  LocalApplyFailed: 'local_apply_failed',
} as const;

export type DispatchResult =
  | {
      readonly ok: true;
      readonly command: Command;
      /** What undoes it (null = not reversible); dispatchGroup gathers these into one toast. */
      readonly inverse: InverseCommand | null;
    }
  | {
      readonly ok: false;
      readonly reason: typeof DISPATCH_FAILURE.Invalid;
      readonly issues: readonly ParseIssue[];
    }
  | {
      readonly ok: false;
      readonly reason: typeof DISPATCH_FAILURE.Refused;
      readonly refusal: RefusalReason;
    }
  | { readonly ok: false; readonly reason: typeof DISPATCH_FAILURE.NotReady }
  | {
      readonly ok: false;
      readonly reason: typeof DISPATCH_FAILURE.LocalApplyFailed;
      readonly detail: string;
    };

export type Dispatch = <K extends ImplementedKind>(
  input: DispatchInput<K>,
  options?: DispatchOptions,
) => DispatchResult;

export type DispatchDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly userId: string;
  readonly deviceId: string;
  readonly clock: Clock;
  readonly newId: () => string;
  /**
   * A command joined the outbox (the sync's trigger). Its gesture may still be open: it must only
   * note it, never read or send. A throw is reported and leaves the command applied.
   */
  readonly onEnqueued: () => void;
  /** Sink of a local apply that threw; defaults to the error sink. */
  readonly reportError?: ReportSyncError;
};
