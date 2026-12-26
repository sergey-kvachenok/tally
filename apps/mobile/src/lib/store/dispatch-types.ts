import type {
  Clock,
  Command,
  ImplementedKind,
  ParseIssue,
  PayloadOf,
  RefusalReason,
} from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';
import type { ZoneOffset } from '@tally/shared/workout';

import type { LocalDb } from '../db/local-db';
import type { ReportError } from '../errors/error-sink';
import type { AppStore } from './app-store';
import type { ToastStore } from './toast-store';

/** What a payload builder gets: the dispatch id source, and the time and the day, for one that is a fact. */
type PayloadContext = {
  readonly newId: () => string;
  readonly now: string;
  /** The day where the phone is (localDayOf). */
  readonly today: () => string;
};

/** A payload, or a builder for payloads that need new entity ids or the current time. */
type PayloadInput<K extends ImplementedKind> =
  PayloadOf<K> | ((context: PayloadContext) => PayloadOf<K>);

export type DispatchInput<K extends ImplementedKind = ImplementedKind> = {
  readonly kind: K;
  readonly payload: PayloadInput<K>;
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
export type DispatchFailure = (typeof DISPATCH_FAILURE)[keyof typeof DISPATCH_FAILURE];

export type DispatchResult =
  | {
      readonly ok: true;
      /** What undoes it (null = not reversible); dispatchGroup gathers these into one toast. */
      readonly inverse: Command | null;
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
  readonly clock: Clock;
  readonly zone: ZoneOffset;
  readonly newId: () => string;
  readonly report: ReportError;
};
