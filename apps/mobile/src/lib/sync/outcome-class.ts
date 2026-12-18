import { type RefusedOutcome, SERVER_REFUSAL } from '@tally/shared/commands';

import { HTTP_STATUS } from './http-status';
import { SYNC_ERROR_KIND, type SyncErrorKind } from './report-sync-error';
import { CALL_FAILURE, type CallResult } from './server-call';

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
  /** The server keeps refusing the stored user's token: held, never resent in a loop. */
  CredentialRejected: 'credential_rejected',
  /** register_device answered that this phone is not the open one: held, nothing erased. */
  NotOpen: 'not_open',
  /** The registration's seed is missing or invalid, or the server refused its arguments. */
  RegistrationRefused: 'registration_refused',
  /** An outbox row that does not hold the command it is keyed by: held, nothing sent. */
  LocalCorrupt: 'local_corrupt',
  /** The phone's own SQLite failed during a pass: nothing settled, tried again later. */
  LocalFailure: 'local_failure',
} as const;
export type SyncClass = (typeof SYNC_CLASS)[keyof typeof SYNC_CLASS];

/** What a pass does after a class: try again after a backoff, or hold until start or foreground. */
export const SYNC_STOP = { Backoff: 'backoff', Held: 'held' } as const;
export type SyncStop = (typeof SYNC_STOP)[keyof typeof SYNC_STOP];
/** The classes that stop a pass (a re-registration does not). */
export type StopClass = Exclude<SyncClass, typeof SYNC_CLASS.Reregister>;

type ClassPolicy = { readonly stop: SyncStop; readonly report: SyncErrorKind };

/** Per class: whether the pass backs off or holds, and the kind its incident is reported as. */
export const CLASS_POLICY: Readonly<Record<StopClass, ClassPolicy>> = {
  [SYNC_CLASS.RuleRefusal]: { stop: SYNC_STOP.Held, report: SYNC_ERROR_KIND.Refused },
  [SYNC_CLASS.Retry]: { stop: SYNC_STOP.Backoff, report: SYNC_ERROR_KIND.Send },
  [SYNC_CLASS.Network]: { stop: SYNC_STOP.Backoff, report: SYNC_ERROR_KIND.Send },
  [SYNC_CLASS.Malformed]: { stop: SYNC_STOP.Backoff, report: SYNC_ERROR_KIND.MalformedAnswer },
  [SYNC_CLASS.TooLarge]: { stop: SYNC_STOP.Held, report: SYNC_ERROR_KIND.TooLarge },
  [SYNC_CLASS.AuthLost]: { stop: SYNC_STOP.Held, report: SYNC_ERROR_KIND.SessionLost },
  [SYNC_CLASS.CredentialRejected]: {
    stop: SYNC_STOP.Held,
    report: SYNC_ERROR_KIND.CredentialRejected,
  },
  [SYNC_CLASS.NotOpen]: { stop: SYNC_STOP.Held, report: SYNC_ERROR_KIND.NotOpenPhone },
  [SYNC_CLASS.RegistrationRefused]: { stop: SYNC_STOP.Held, report: SYNC_ERROR_KIND.Registration },
  [SYNC_CLASS.LocalCorrupt]: { stop: SYNC_STOP.Held, report: SYNC_ERROR_KIND.Local },
  [SYNC_CLASS.LocalFailure]: { stop: SYNC_STOP.Backoff, report: SYNC_ERROR_KIND.Local },
};

/** The call a class came from: the registration or the send of a batch. */
export const SYNC_PHASE = { Register: 'register', Send: 'send' } as const;
export type SyncPhase = (typeof SYNC_PHASE)[keyof typeof SYNC_PHASE];

/**
 * PostgreSQL's class of data exceptions (SQLSTATE 22xxx): the server refused the data a call sent,
 * which the same call would be refused again for (register_device's arguments).
 */
const DATA_EXCEPTION_CLASS = '22';

type FailedCall = Extract<CallResult, { ok: false }>;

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
    case CALL_FAILURE.Http:
      if (phase === SYNC_PHASE.Register && call.code.startsWith(DATA_EXCEPTION_CLASS)) {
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
