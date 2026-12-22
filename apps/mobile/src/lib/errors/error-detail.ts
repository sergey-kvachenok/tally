/** What a report or an error-shaped result says of a caught value: its message, or its text. */
export const errorDetail = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
