import { type ReportError, reportError } from '../errors/error-sink';
import { DatabaseRefused } from './database-refused';

const isRefused = (cause: unknown): boolean =>
  cause instanceof DatabaseRefused || (cause instanceof Error && isRefused(cause.cause));

/**
 * For whatever runs over the database: a refused one is one failure, reported by the start or the loss of
 * the runtime, never by each command, group or "Undo" that meets it too.
 */
export const reportUnlessRefused: ReportError = (kind, operation, cause) => {
  if (!isRefused(cause)) reportError(kind, operation, cause);
};
