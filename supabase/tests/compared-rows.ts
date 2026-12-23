import type { TableName } from '@tally/shared/model';
import { TEST_ID } from '@tally/shared/testing';
import { expect } from 'vitest';

import { createSqliteReadModel } from '../../apps/mobile/src/lib/db/sqlite-read-model';
import { SYNC_CLASS } from '../../apps/mobile/src/lib/sync/outcome-class';
import type { Row, SchemaDb } from './harness';
import { type Phone, refuseOnServer } from './phone';
import { storedRows } from './stored-rows';

// The rows of some tables on the phone and on the server in one form, and what a test does with a
// refused command: the gestures of the plaque.

const SERVER_CLOCKS: readonly string[] = ['updatedAt', 'createdAt'];

/** The fields both sides store, in the order of the ids: the server's own clocks are its own. */
const compared = (rows: readonly Row[]): readonly Row[] =>
  rows
    .map((row) =>
      Object.fromEntries(Object.entries(row).filter(([field]) => !SERVER_CLOCKS.includes(field))),
    )
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));

export const rowsOnPhone = (phone: Phone, tables: readonly TableName[]): readonly Row[] => {
  const model = createSqliteReadModel(phone.local, TEST_ID.User);
  return compared(tables.flatMap((table) => model.rows(table)));
};

export const rowsOnServer = async (
  db: SchemaDb,
  tables: readonly TableName[],
): Promise<readonly Row[]> => {
  const rows: Row[] = [];
  for (const table of tables) rows.push(...(await storedRows(db, table)));
  return compared(rows);
};

export const syncAll = async (phone: Phone): Promise<void> => {
  expect(await phone.runtime.syncOnce()).toEqual({ done: true });
};

/** The server refuses the waiting command `id`; the phone knows it. */
export const refuseCommand = async (db: SchemaDb, phone: Phone, id: string): Promise<void> => {
  await refuseOnServer(db, phone, id);
  expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
};

/** «Отменить» of «Убрать». */
export const undoDiscard = (phone: Phone): void => {
  const { current } = phone.toasts.getState();
  if (current?.kind !== 'discarded') throw new Error('no «Отменить»');
  current.undo();
};
