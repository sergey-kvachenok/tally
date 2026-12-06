import type { LocalDb } from './local-db';

// Commands of other devices this phone already applied through Realtime, kept across
// restarts so the pull's command-log replay never applies one twice (a second apply is
// refused locally or rewrites older field values). Pruned once the command-log bookmark has
// passed them: the replay never reads them again.

export const markForeignApplied = (db: LocalDb, commandId: string, appliedAt: string): void => {
  db.run(
    `INSERT INTO applied_foreign (command_id, applied_at) VALUES (?, ?)
     ON CONFLICT (command_id) DO NOTHING`,
    [commandId, appliedAt],
  );
};

export const isForeignApplied = (db: LocalDb, commandId: string): boolean =>
  db.all('SELECT 1 FROM applied_foreign WHERE command_id = ?', [commandId]).length > 0;

/** Drops ids applied strictly before `before` (instants compared, not strings). */
export const pruneForeignApplied = (db: LocalDb, before: string): void => {
  const limit = Date.parse(before);
  const stale = db
    .all('SELECT command_id, applied_at FROM applied_foreign')
    .filter((row) => Date.parse(String(row.applied_at)) < limit)
    .map((row) => String(row.command_id));
  for (const id of stale) db.run('DELETE FROM applied_foreign WHERE command_id = ?', [id]);
};
