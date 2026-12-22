import { reportError } from '../errors/error-sink';

// Failures that nothing else surfaces (degradation is loud): a local apply that threw, a runtime
// that did not start, a sync that could not be woken, and each sync incident outcome-class.ts names (reported once per incident:
// incident-reporter.ts). Tests inject their own; the app hands them to the error sink.

export const SYNC_ERROR_KIND = {
  Runtime: 'runtime',
  LocalApply: 'local_apply',
  /** A command was applied and queued, but the sync could not be told of it. */
  Wake: 'sync_wake',
  /** A command the server refused as a rule: it waits for the user. */
  Refused: 'sync_refused',
  /** The command at the head of the queue failed to go several times in a row. */
  StuckHead: 'sync_stuck_head',
  /** A call of no queue head (the sign-up, the registration, the session, the catalog) failed. */
  Send: 'sync_send',
  /** An answer the shared answer rules refuse: a contract break. */
  MalformedAnswer: 'sync_malformed_answer',
  /** A single command a gateway refused as too large. */
  TooLarge: 'sync_too_large',
  /** No persisted session of the stored user: nothing is sent until the user signs in. */
  SessionLost: 'sync_session_lost',
  /** The phone has no account, and the session it found is not one it may take. */
  Binding: 'sync_binding',
  /** The server keeps refusing the stored user's token. */
  CredentialRejected: 'sync_credential_rejected',
  /** register_device answered that this phone is not the account's open phone. */
  NotOpenPhone: 'sync_not_open_phone',
  /** The registration cannot be made: its seed is missing or the server refused its arguments. */
  Registration: 'sync_registration',
  /** The phone's own outbox or SQLite failed under the sync. */
  Local: 'sync_local',
} as const;
export type SyncErrorKind = (typeof SYNC_ERROR_KIND)[keyof typeof SYNC_ERROR_KIND];

export type ReportSyncError = (kind: SyncErrorKind, detail: string) => void;

/** The app's reporter: the error sink (console, and Sentry tagged with the kind when on). */
export const appSyncErrorReporter: ReportSyncError = (kind, detail) => {
  reportError(kind, detail);
};
