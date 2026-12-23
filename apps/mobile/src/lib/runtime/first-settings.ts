import { type Clock, ROW_CHANGE_OP } from '@tally/shared/commands';
import { initialSettings, type Locale, TABLE_NAME } from '@tally/shared/model';

import { clientTsAt, keepClientTs } from '../db/client-ts';
import type { LocalDb } from '../db/local-db';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { writeRowChanges } from '../db/write-row-changes';
import { type RegistrationSeed, writeRegistrationSeed } from '../sync/registration';

// The phone's first settings row (requirements 8: the language is the phone's, the rest the
// defaults), written by a system writer, never by dispatch (decisions/offline.md, "System writers
// never dispatch"). The same transaction keeps it as the registration's seed: the row the server
// makes the account's first settings row of (decisions/data-model.md, "One write path"). Both are
// written, or neither; a phone that has its row writes nothing.

/** Writes the first settings row and its seed when the phone has no settings row. */
export const ensureFirstSettings = (
  db: LocalDb,
  userId: string,
  locale: Locale,
  clock: Clock,
): void => {
  if (createSqliteReadModel(db, userId).getSettings(userId) !== null) return;
  const clientTs = clientTsAt(db, clock().toISOString());
  const row: RegistrationSeed = {
    ...initialSettings(userId, locale),
    clientTs,
    updatedAt: clientTs,
  };
  db.transaction(() => {
    writeRowChanges(db, [
      { table: TABLE_NAME.UserSettings, op: ROW_CHANGE_OP.Upsert, id: userId, row, clientTs },
    ]);
    writeRegistrationSeed(db, row);
    keepClientTs(db, clientTs);
  });
};
