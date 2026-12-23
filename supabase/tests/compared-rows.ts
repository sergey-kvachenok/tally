import { type CommandOutcome, COMMAND_SOURCE, ROW_CHANGE_OP } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';
import { TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';
import { expect } from 'vitest';

import { createSqliteReadModel } from '../../apps/mobile/src/lib/db/sqlite-read-model';
import { SYNC_CLASS } from '../../apps/mobile/src/lib/sync/outcome-class';
import type { Row, SchemaDb } from './harness';
import { applied, type Phone, refuseOnServer } from './phone';
import { storedRows } from './stored-rows';
import { callerOf, seedAccount, send } from './write-path';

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

/** The rows as the user knows them: an «Отменить» writes them with a later clock. */
export const unclocked = (rows: readonly Row[]): readonly Row[] =>
  rows.map((row) => ({ ...row, clientTs: null }));

export const syncAll = async (phone: Phone): Promise<void> => {
  expect(await phone.runtime.syncOnce()).toEqual({ done: true });
};

/** The server refuses the waiting command `id`; the phone knows it. */
export const refuseCommand = async (db: SchemaDb, phone: Phone, id: string): Promise<void> => {
  await refuseOnServer(db, phone, id);
  expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
};

/** «Отменить» of the last command that has one. */
export const undoLast = (phone: Phone): void => {
  const { current } = phone.toasts.getState();
  if (current?.kind !== 'undo') throw new Error('no «Отменить»');
  for (const inverse of current.inverses) {
    applied(phone.runtime.dispatch({ ...inverse, source: COMMAND_SOURCE.Ui }));
  }
};

/** «Отменить» of «Убрать». */
export const undoDiscard = (phone: Phone): void => {
  const { current } = phone.toasts.getState();
  if (current?.kind !== 'discarded') throw new Error('no «Отменить»');
  current.undo();
};

/** The device a stranger's commands are sent from. */
const STRANGER_DEVICE = testUuid(262);

/** The server's refusal of a command of another account per row it aims a delete at. */
export const deletedByStranger = async (
  db: SchemaDb,
  kind: string,
  rows: readonly { readonly table: TableName; readonly id: string }[],
): Promise<readonly CommandOutcome['refusalReason'][]> => {
  await seedAccount(db, TEST_ID.OtherUser, { device: STRANGER_DEVICE });
  const refusals: CommandOutcome['refusalReason'][] = [];
  for (const [n, { table, id }] of rows.entries()) {
    const command = {
      commandId: testUuid(800 + n),
      clientTs: TEST_NOW,
      deviceId: STRANGER_DEVICE,
      kind,
      source: COMMAND_SOURCE.Ui,
      payload: {},
      changes: [{ table, op: ROW_CHANGE_OP.Delete, id, clientTs: TEST_NOW }],
    };
    const [outcome] = await send(db, callerOf(TEST_ID.OtherUser), [command]);
    refusals.push(outcome?.refusalReason ?? null);
  }
  return refusals;
};
