// Kinds of app failures outside sync (sync kinds: SYNC_ERROR_KIND) and the Sentry limits.

export const APP_ERROR_KIND = {
  /** A render threw; the expo-router ErrorBoundary shows the error screen. */
  Render: 'render',
  /** Web previews: the theme fonts did not load. */
  WebFonts: 'web_fonts',
  /** EXPO_PUBLIC_SENTRY_DSN is set but malformed: reporting stays off. */
  ErrorReporting: 'error_reporting',
  /** A signal of the timer could not be played. */
  Signal: 'signal',
  /** Whether the phone has a network could not be read. */
  Network: 'network',
  /** Rows of the phone that belong together are not all there. */
  IncompleteRows: 'incomplete_rows',
} as const;

/** Share of sessions whose performance traces are sent; profiling stays off. */
export const TRACES_SAMPLE_RATE = 0.1;

/** Prefix of every line the sink writes to the console (dev client, device logs). */
export const ERROR_LOG_PREFIX = '[tally]';
