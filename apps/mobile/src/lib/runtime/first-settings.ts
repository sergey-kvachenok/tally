import { type Clock, ROW_CHANGE_OP } from '@tally/shared/commands';
import { initialSettings, type Locale, TABLE_NAME } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { writeRowChanges } from '../db/write-row-changes';

/**
 * Writes the phone's first settings row when it has none (requirements 8: the language is the phone's,
 * the rest the defaults). The start writes it, not the user, so it is no command and has no «Отменить».
 */
export const ensureFirstSettings = (
  db: LocalDb,
  userId: string,
  locale: Locale,
  clock: Clock,
): void => {
  if (createSqliteReadModel(db, userId).getSettings(userId) !== null) return;
  const row = initialSettings(userId, locale);
  writeRowChanges(
    db,
    [{ table: TABLE_NAME.UserSettings, op: ROW_CHANGE_OP.Upsert, id: userId, row }],
    clock().toISOString(),
  );
};
