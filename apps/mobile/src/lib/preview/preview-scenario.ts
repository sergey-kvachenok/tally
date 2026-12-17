// The web previews' scenarios (decisions/platform.md). No imports: scripts/screenshots.mjs
// reads this file directly, so the scenarios it captures are these.

export const PREVIEW_SCENARIO = {
  /** The screen as a first launch shows it: settings only, nothing waiting. */
  Base: 'base',
  /** No network, three changes waiting. */
  Offline: 'offline',
  /** Two changes a rule refused: the sync banner with "Try again" and "Discard". */
  Unsaved: 'unsaved',
} as const;
export type PreviewScenario = (typeof PREVIEW_SCENARIO)[keyof typeof PREVIEW_SCENARIO];
