import {
  type RefusedOutcome,
  REGISTRATION_REFUSED_SQLSTATE,
  SERVER_REFUSAL,
} from '@tally/shared/commands';

import { STUCK_HEAD_REPORT_AFTER } from './constants';
import { HTTP_STATUS } from './http-status';
import { SYNC_ERROR_KIND, type SyncErrorKind } from './report-sync-error';
import { CALL_FAILURE, type FailedCall } from './server-call';

// The one place that decides what a server answer, or the lack of one, does to the queue
// (decisions/offline.md, "One place classes a server answer"). An answer is first accepted by the
// shared answer rules (validateAnswer); the applied prefix leaves the outbox, and the terminal
// outcome or the failed call is classed here. The phone never deletes what the user logged
// because of an answer, and nothing here erases anything (CLAUDE.md, "Invariants").

export const SYNC_CLASS = {
  /** A rule refused the command: marked with its reason; nothing is sent while it waits. */
  RuleRefusal: 'rule_refusal',
  /** The device is not registered: register again, then resend from it, once per head. */
  Reregister: 'reregister',
  /** apply_failed, or an error status: the command stays, sent again after a backoff. */
  Retry: 'retry',
  /** No answer (status 0), or a session that could not be read: kept, sent again later. */
  Network: 'network',
  /** An answer the rules refuse, or a body the client could not read: kept, sent again. */
  Malformed: 'malformed',
  /** A single command refused as too large: held, no request repeated in a loop. */
  TooLarge: 'too_large',
  /** No persisted session of the stored user: held until the user signs in. */
  AuthLost: 'auth_lost',
  /**
   * A phone without an account found a session it must not be bound to: not anonymous, or without a
   * valid user id. Held.
   */
  ForeignSession: 'foreign_session',
  /** The server keeps refusing the stored user's token: held, never resent in a loop. */
  CredentialRejected: 'credential_rejected',
  /** register_device answered that this phone is not the open one: held, nothing erased. */
  NotOpen: 'not_open',
  /** The registration's seed is missing or invalid, or the server refused its arguments. */
  RegistrationRefused: 'registration_refused',
  /**
   * An outbox row that does not hold the command it is keyed by, or rows that cannot become the
   * account's: held, nothing sent.
   */
  LocalCorrupt: 'local_corrupt',
  /** The phone's own SQLite failed during a pass: nothing settled, tried again later. */
  LocalFailure: 'local_failure',
  /** The app left the foreground: nothing failed, the next foreground goes on. */
  Inactive: 'inactive',
} as const;
export type SyncClass = (typeof SYNC_CLASS)[keyof typeof SYNC_CLASS];

/**
 * What a stopped pass waits for: a backoff, the next start or foreground (held), or, when the app
 * only left the foreground, its return (paused: no failure, so neither reported nor counted).
 */
export const SYNC_STOP = { Backoff: 'backoff', Held: 'held', Paused: 'paused' } as const;
export type SyncStop = (typeof SYNC_STOP)[keyof typeof SYNC_STOP];
/** The classes that stop a pass (a re-registration does not). */
export type StopClass = Exclude<SyncClass, typeof SYNC_CLASS.Reregister>;
/** The classes that are failures, each with its policy. */
export type FailureClass = Exclude<StopClass, typeof SYNC_CLASS.Inactive>;

/** How an incident is reported: as which kind, after how many failures in a row. */
type Reporting = { readonly kind: SyncErrorKind; readonly after: number };
type ClassPolicy = {
  readonly stop: Exclude<SyncStop, typeof SYNC_STOP.Paused>;
  readonly report: Reporting;
  /** For a failure of the command at the head of the queue, when it is reported another way. */
  readonly atHead?: Reporting;
};

const atOnce = (kind: SyncErrorKind): Reporting => ({ kind, after: 1 });
/** A failed call the next try may cure: the queue's head is given several before it is stuck. */
const TRY_AGAIN: ClassPolicy = {
  stop: SYNC_STOP.Backoff,
  report: atOnce(SYNC_ERROR_KIND.Send),
  atHead: { kind: SYNC_ERROR_KIND.StuckHead, after: STUCK_HEAD_REPORT_AFTER },
};
const held = (kind: SyncErrorKind): ClassPolicy => ({
  stop: SYNC_STOP.Held,
  report: atOnce(kind),
});

/** Per class: whether the pass backs off or holds, and how its incident is reported. */
const CLASS_POLICY: Readonly<Record<FailureClass, ClassPolicy>> = {
  [SYNC_CLASS.RuleRefusal]: held(SYNC_ERROR_KIND.Refused),
  [SYNC_CLASS.Retry]: TRY_AGAIN,
  [SYNC_CLASS.Network]: TRY_AGAIN,
  [SYNC_CLASS.Malformed]: {
    stop: SYNC_STOP.Backoff,
    report: atOnce(SYNC_ERROR_KIND.MalformedAnswer),
  },
  [SYNC_CLASS.TooLarge]: held(SYNC_ERROR_KIND.TooLarge),
  [SYNC_CLASS.AuthLost]: held(SYNC_ERROR_KIND.SessionLost),
  [SYNC_CLASS.ForeignSession]: held(SYNC_ERROR_KIND.Binding),
  [SYNC_CLASS.CredentialRejected]: held(SYNC_ERROR_KIND.CredentialRejected),
  [SYNC_CLASS.NotOpen]: held(SYNC_ERROR_KIND.NotOpenPhone),
  [SYNC_CLASS.RegistrationRefused]: held(SYNC_ERROR_KIND.Registration),
  [SYNC_CLASS.LocalCorrupt]: held(SYNC_ERROR_KIND.Local),
  [SYNC_CLASS.LocalFailure]: { stop: SYNC_STOP.Backoff, report: atOnce(SYNC_ERROR_KIND.Local) },
};

/** Whether a class is a failure: reported, and counted by its policy. */
export const isFailure = (cls: StopClass): cls is FailureClass => cls !== SYNC_CLASS.Inactive;

/** What a pass stopped at `cls` waits for. */
export const stopOf = (cls: StopClass): SyncStop =>
  isFailure(cls) ? CLASS_POLICY[cls].stop : SYNC_STOP.Paused;

/** How a failure of `cls` is reported, at the head of the queue or, with null, before any head. */
export const reportingOf = (cls: FailureClass, head: string | null): Reporting => {
  const { report, atHead } = CLASS_POLICY[cls];
  return head === null ? report : (atHead ?? report);
};

/**
 * What a class came from: a part of a pass (the binding, the registration, the send of a batch), the
 * read of the server's copies for a discard, or the fetch of the catalog.
 */
export const SYNC_PHASE = {
  Bind: 'bind',
  Register: 'register',
  Send: 'send',
  Discard: 'discard',
  Catalog: 'catalog',
} as const;
export type SyncPhase = (typeof SYNC_PHASE)[keyof typeof SYNC_PHASE];

/** Whether a call failed on the phone's session: that is never a failure of the command it carried. */
export const failedOnSession = (call: FailedCall): boolean =>
  call.failure === CALL_FAILURE.NoSession || call.failure === CALL_FAILURE.SessionUnreadable;

/** The class of a call that got no usable answer; `attempted` is how many commands it carried. */
export const classifyCall = (phase: SyncPhase, call: FailedCall, attempted: number): StopClass => {
  switch (call.failure) {
    case CALL_FAILURE.NoSession:
      return SYNC_CLASS.AuthLost;
    case CALL_FAILURE.CredentialRejected:
      return SYNC_CLASS.CredentialRejected;
    case CALL_FAILURE.SessionUnreadable:
    case CALL_FAILURE.Network:
      return SYNC_CLASS.Network;
    case CALL_FAILURE.Malformed:
      return SYNC_CLASS.Malformed;
    case CALL_FAILURE.Inactive:
      return SYNC_CLASS.Inactive;
    case CALL_FAILURE.Http:
      // Refused arguments would be refused again; a registration that failed otherwise is tried again.
      if (phase === SYNC_PHASE.Register && call.code === REGISTRATION_REFUSED_SQLSTATE) {
        return SYNC_CLASS.RegistrationRefused;
      }
      return call.status === HTTP_STATUS.PayloadTooLarge && attempted === 1
        ? SYNC_CLASS.TooLarge
        : SYNC_CLASS.Retry;
  }
};

/**
 * The class of the outcome that stopped a batch. `reregistered` says whether this head already
 * had its one re-registration in this process run.
 */
export const classifyRefusal = (terminal: RefusedOutcome, reregistered: boolean): SyncClass => {
  if (terminal.refusalReason === SERVER_REFUSAL.ApplyFailed) return SYNC_CLASS.Retry;
  if (terminal.refusalReason === SERVER_REFUSAL.DeviceNotRegistered && !reregistered) {
    return SYNC_CLASS.Reregister;
  }
  return SYNC_CLASS.RuleRefusal;
};
