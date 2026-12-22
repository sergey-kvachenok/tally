import type { SentCommand } from '@tally/shared/commands';
import { TABLE_NAME, TABLE_OWNER, type TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { decodeEntries, readOutboxEntries, rewriteEnvelopes } from '../db/outbox';
import { PHONE_SYNCED_TABLES } from '../db/schema/local-tables';
import { deleteSyncMeta, readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { isKeyedByOwner, ownerColumnOf } from '../db/table-schemas';
import { rebindRegistrationSeed } from './registration';

// The one replacement of the phone's provisional owner by its account (decisions/account.md, "The
// account appears with the network"): in one transaction the rows, the row changes of the waiting
// commands and the registration's seed change their owner, the user is stored and the provisional id
// is gone. Only the fields that name an owner change (TABLE_OWNER), never a text that
// happens to hold the id. What it cannot rewrite it refuses before any write; a write that throws
// rolls everything back.

type RebindResult = { readonly ok: true } | { readonly ok: false; readonly detail: string };
type SentChange = SentCommand['changes'][number];
type KnownChange = SentChange & { readonly table: TableName };
type Fields = Readonly<Record<string, unknown>>;
type Owners = { readonly from: string; readonly to: string };

const isOfKnownTable = (change: SentChange): change is KnownChange =>
  Object.values(TABLE_NAME).some((name) => name === change.table);

const reboundFields = (table: TableName, fields: Fields, { from, to }: Owners): Fields =>
  fields[TABLE_OWNER[table]] === from ? { ...fields, [TABLE_OWNER[table]]: to } : fields;

/** The change with its owner replaced: in its row or patch, and in its id where the owner is the key. */
const reboundChange = (change: KnownChange, owners: Owners): SentChange => {
  const { table } = change;
  const id = isKeyedByOwner(table) && change.id === owners.from ? owners.to : change.id;
  if ('row' in change) return { ...change, id, row: reboundFields(table, change.row, owners) };
  if ('patch' in change) {
    return { ...change, id, patch: reboundFields(table, change.patch, owners) };
  }
  return { ...change, id };
};

/** The phone's tables that already hold a row of `owner`. */
const tablesOwnedBy = (db: LocalDb, owner: string): readonly TableName[] =>
  PHONE_SYNCED_TABLES.filter(
    (table) =>
      db.all(`SELECT 1 FROM ${table} WHERE ${ownerColumnOf(table)} = ? LIMIT 1`, [owner]).length >
      0,
  );

/** Makes everything the phone holds the account's, all or nothing. */
export const rebindOwner = (db: LocalDb, accountId: string): RebindResult =>
  db.transaction(() => {
    const provisional = readSyncMeta(db, SYNC_META_KEY.ProvisionalOwnerId);
    if (provisional === null) return { ok: false, detail: 'the phone has no provisional owner' };
    const taken = tablesOwnedBy(db, accountId);
    if (taken.length > 0) {
      return { ok: false, detail: `${taken.join()} already holds a row of the account` };
    }
    const decoded = decodeEntries(readOutboxEntries(db));
    if (!decoded.ok) return decoded;
    const rewritten: SentCommand[] = [];
    const owners = { from: provisional, to: accountId };
    for (const command of decoded.commands) {
      if (!command.changes.every(isOfKnownTable)) {
        return { ok: false, detail: `${command.commandId}: a change of a table the phone has not` };
      }
      const changes = command.changes.map((change) => reboundChange(change, owners));
      rewritten.push({ ...command, changes });
    }
    for (const table of PHONE_SYNCED_TABLES) {
      const owner = ownerColumnOf(table);
      db.run(`UPDATE ${table} SET ${owner} = ? WHERE ${owner} = ?`, [accountId, provisional]);
    }
    rewriteEnvelopes(db, rewritten);
    rebindRegistrationSeed(db, provisional, accountId);
    writeSyncMeta(db, SYNC_META_KEY.UserId, accountId);
    deleteSyncMeta(db, SYNC_META_KEY.ProvisionalOwnerId);
    return { ok: true };
  });
