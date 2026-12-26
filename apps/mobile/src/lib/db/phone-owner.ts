import { columnNamesOf } from '@tally/shared/model';
import { z } from 'zod';

import type { LocalDb } from './local-db';

// Whose the rows of the phone are, until step 3b takes the owner out of them. A phone that once had an
// account keeps the id of its user; every other one has an id made on the phone. The table and its keys
// are named as the builds before 3a named them, so a database of theirs opens with its rows.

export const PHONE_META_TABLE = 'sync_meta';

const OWNER_KEY = { User: 'user_id', Provisional: 'provisional_owner_id' } as const;

/** The owner of the table's shape: its DDL is generated from it. */
export const phoneMetaRowSchema = z.object({ key: z.enum(OWNER_KEY), value: z.string() });

const C = columnNamesOf(phoneMetaRowSchema);

const read = (db: LocalDb, key: string): string | null => {
  const [row] = db.all(`SELECT ${C.value} FROM ${PHONE_META_TABLE} WHERE ${C.key} = ?`, [key]);
  const value = row?.[C.value];
  return typeof value === 'string' ? value : null;
};

/** The owner of the phone's rows; a phone without one gets an id of its own and keeps it. */
export const phoneOwnerOf = (db: LocalDb, newId: () => string): string => {
  const known = read(db, OWNER_KEY.User) ?? read(db, OWNER_KEY.Provisional);
  if (known !== null) return known;
  const id = newId();
  db.run(`INSERT INTO ${PHONE_META_TABLE} (${C.key}, ${C.value}) VALUES (?, ?)`, [
    OWNER_KEY.Provisional,
    id,
  ]);
  return id;
};
