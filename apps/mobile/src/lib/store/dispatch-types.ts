import type {
  Clock,
  Command,
  CommandPriority,
  CommandSource,
  ImplementedKind,
  InverseCommand,
  ParseIssue,
  PayloadOf,
  RefusalReason,
} from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import type { ReportSyncError } from '../sync/report-sync-error';
import type { AppStore } from './app-store';
import type { ToastStore } from './toast-store';

/** What a payload builder gets: the dispatch id source and the command's instant. */
export type PayloadContext = { readonly newId: () => string; readonly now: string };

/** A payload, or a builder for payloads that need new entity ids or the current time. */
export type PayloadInput<K extends ImplementedKind> =
  PayloadOf<K> | ((context: PayloadContext) => PayloadOf<K>);

export type DispatchInput<K extends ImplementedKind = ImplementedKind> = {
  readonly kind: K;
  readonly payload: PayloadInput<K>;
  readonly source: CommandSource;
  /** Defaults per kind (defaultPriorityOf). */
  readonly priority?: CommandPriority;
};

/** Any one kind's input (a distributive union): lists of inputs for dispatchGroup. */
export type AnyDispatchInput = { [K in ImplementedKind]: DispatchInput<K> }[ImplementedKind];

export type DispatchOptions = {
  /** false for the toast's own inverse: undoing an undo shows no second toast. */
  readonly undoable?: boolean;
};

export const DISPATCH_FAILURE = {
  Invalid: 'invalid',
  Refused: 'refused',
  NotReady: 'not_ready',
  /** The local apply threw (SQLite, a bug): nothing was written; reported, never thrown. */
  LocalApplyFailed: 'local_apply_failed',
  /** The envelope exceeds ENVELOPE_BUDGET_BYTES: nothing was written; reported. */
  TooLarge: 'too_large',
} as const;

export type DispatchResult =
  | {
      readonly ok: true;
      readonly command: Command;
      readonly enqueued: boolean;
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
      readonly reason: typeof DISPATCH_FAILURE.LocalApplyFailed | typeof DISPATCH_FAILURE.TooLarge;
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
  /** Called after a command entered the outbox (the sync trigger, debounced there). */
  readonly onEnqueued: () => void;
  /** Sink of a local apply that threw; defaults to the error sink. */
  readonly reportError?: ReportSyncError;
};
