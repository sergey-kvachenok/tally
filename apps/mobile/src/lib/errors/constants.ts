// The kinds of failures the app reports (decisions/local-data.md, "Errors").

export const ERROR_KIND = {
  /** What nothing in the app caught: Sentry finds it itself. */
  Crash: 'crash',
  /** A render threw; the expo-router ErrorBoundary shows the error screen. */
  Render: 'render',
  /** The runtime did not start: the database, a migration, the shipped catalog. */
  Runtime: 'runtime',
  /** A command threw while it was written, or was written and could not be shown. */
  LocalApply: 'local_apply',
  /** A command met what should not be and settled it by itself (APPLY_PROBLEM): the clock was set back. */
  Settled: 'settled',
  /** What a screen asks of the history could not be read. */
  HistoryRead: 'history_read',
  /** A signal of the timer could not be played. */
  Signal: 'signal',
  /** Rows of the phone that belong together are not all there. */
  IncompleteRows: 'incomplete_rows',
  /** Web previews: the theme fonts did not load. */
  WebFonts: 'web_fonts',
  /** EXPO_PUBLIC_SENTRY_DSN is set but malformed: reporting stays off. */
  ErrorReporting: 'error_reporting',
} as const;
export type ErrorKind = (typeof ERROR_KIND)[keyof typeof ERROR_KIND];

/** Whether a kind goes to Sentry: only what has to be fixed does. The phone's log has every one. */
export const IS_SENT: Readonly<Record<ErrorKind, boolean>> = {
  [ERROR_KIND.Crash]: true,
  [ERROR_KIND.Render]: true,
  [ERROR_KIND.Runtime]: true,
  [ERROR_KIND.LocalApply]: true,
  // It is the phone's, not the app's: nothing to fix.
  [ERROR_KIND.Settled]: false,
  [ERROR_KIND.HistoryRead]: true,
  [ERROR_KIND.Signal]: true,
  [ERROR_KIND.IncompleteRows]: true,
  [ERROR_KIND.WebFonts]: false,
  // Without a DSN there is nowhere to send it.
  [ERROR_KIND.ErrorReporting]: false,
};

/** Prefix of every line the sink writes to the console (dev client, device logs). */
export const ERROR_LOG_PREFIX = '[tally]';
