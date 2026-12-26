import { TABLE_KEY, type TableName, type TableOp } from '../../model/row-change-tables';
import type { Command, InverseCommand } from '../command';
import type { RefusalReason } from '../refusal';
import type { ApplyRefusal, ApplySuccess } from './apply-result';
import type { StoredRow } from './merge-row-change';
import type { TableRow } from './read-model';
import { ROW_CHANGE_OP, type RowChange } from './row-change';

// Builders every applier uses, so the change shape is written once. The casts only widen a
// table-specific change to the RowChange union (TypeScript cannot correlate a generic table).

export const refuse = (refusal: RefusalReason): ApplyRefusal => ({ ok: false, refusal });

export const applied = (changes: readonly RowChange[], inverse?: InverseCommand): ApplySuccess =>
  inverse === undefined ? { ok: true, changes } : { ok: true, changes, inverse };

/** The tables of which a command may send `Op`. */
type TableWith<Op extends TableOp<TableName>> = {
  [T in TableName]: Op extends TableOp<T> ? T : never;
}[TableName];

export const updateRow = <T extends TableWith<typeof ROW_CHANGE_OP.Update>>(
  table: T,
  id: string,
  patch: Partial<TableRow[T]>,
  command: Command,
): RowChange => ({ table, op: ROW_CHANGE_OP.Update, id, patch, clientTs: command.clientTs });

/** The whole row, new or over the one with its key. */
export const upsertRow = <T extends TableWith<typeof ROW_CHANGE_OP.Upsert>>(
  table: T,
  row: TableRow[T],
  command: Command,
): RowChange =>
  ({
    table,
    op: ROW_CHANGE_OP.Upsert,
    id: (row as StoredRow)[TABLE_KEY[table]],
    row,
    clientTs: command.clientTs,
  }) as RowChange;

export const deleteRow = (
  table: TableWith<typeof ROW_CHANGE_OP.Delete>,
  id: string,
  command: Command,
): RowChange => ({ table, op: ROW_CHANGE_OP.Delete, id, clientTs: command.clientTs });

/** The values a patch is about to overwrite: the payload of a same-kind inverse. */
export const previousValues = <T extends object, P extends Partial<T>>(row: T, patch: P): P =>
  Object.fromEntries(Object.keys(patch).map((key) => [key, row[key as keyof T]])) as P;
