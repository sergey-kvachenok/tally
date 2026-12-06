import type { LocalDb } from './local-db';

// Commands of other devices this phone already applied through Realtime, kept across
// restarts so the pull's command-log replay never applies one twice (a second apply is
// refused locally or rewrites older field values). Pruned once the command-log bookmark has
// passed them: the replay never reads them again.

/** date, time, fraction, offset of an ISO or Postgres text timestamp. */
const TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/;

/** Milliseconds: what Date.parse reads on every engine. */
const FRACTION_DIGITS = 3;

/**
 * An instant as ISO (UTC, milliseconds), from the ISO of PostgREST or the Postgres text format
 * of Realtime (`2026-12-06 22:10:49.686123+00`); null when it is neither.
 */
export const toIsoInstant = (text: string): string | null => {
  const match = TIMESTAMP_PATTERN.exec(text);
  if (match === null) return null;
  const [, date, time, fraction = '', zone = 'Z'] = match;
  const offset =
    zone === 'Z' ? zone : `${zone.slice(0, 3)}:${zone.slice(3).replace(':', '') || '00'}`;
  const millis = fraction.slice(0, FRACTION_DIGITS).padEnd(FRACTION_DIGITS, '0');
  const parsed = Date.parse(`${String(date)}T${String(time)}.${millis}${offset}`);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
};

/** Records the id; false when applied_at cannot be read (not recorded, caller reports). */
export const markForeignApplied = (db: LocalDb, commandId: string, appliedAt: string): boolean => {
  const instant = toIsoInstant(appliedAt);
  if (instant === null) return false;
  db.run(
    `INSERT INTO applied_foreign (command_id, applied_at) VALUES (?, ?)
     ON CONFLICT (command_id) DO NOTHING`,
    [commandId, instant],
  );
  return true;
};

export const isForeignApplied = (db: LocalDb, commandId: string): boolean =>
  db.all('SELECT 1 FROM applied_foreign WHERE command_id = ?', [commandId]).length > 0;

/** Drops ids applied strictly before `before` (instants compared, not strings). */
export const pruneForeignApplied = (db: LocalDb, before: string): void => {
  const limit = Date.parse(toIsoInstant(before) ?? before);
  const stale = db
    .all('SELECT command_id, applied_at FROM applied_foreign')
    .filter((row) => Date.parse(String(row.applied_at)) < limit)
    .map((row) => String(row.command_id));
  for (const id of stale) db.run('DELETE FROM applied_foreign WHERE command_id = ?', [id]);
};
