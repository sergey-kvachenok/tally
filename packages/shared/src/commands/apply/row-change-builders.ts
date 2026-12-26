import { TABLE_KEY, type TableName, type TableOp } from '../../model/row-change-tables';
import type { Command } from '../command';
import type { RefusalReason } from '../refusal';
import type { ApplyRefusal, ApplySuccess } from './apply-result';
import type { StoredRow } from './merge-row-change';
import type { TableRow } from './read-model';
import { ROW_CHANGE_OP, type RowChange } from './row-change';

// Builders every applier uses, so the change shape is written once. The casts only widen a
// table-specific change to the RowChange union (TypeScript cannot correlate a generic table).

export const refuse = (refusal: RefusalReason): ApplyRefusal => ({ ok: false, refusal });

export const applied = (changes: readonly RowChange[], inverse?: Command): ApplySuccess =>
  inverse === undefined ? { ok: true, changes } : { ok: true, changes, inverse };

/** The tables a command may write with `Op`. */
type TableWith<Op extends TableOp<TableName>> = {
  [T in TableName]: Op extends TableOp<T> ? T : never;
}[TableName];

export const updateRow = <T extends TableWith<typeof ROW_CHANGE_OP.Update>>(
  table: T,
  id: string,
  patch: Partial<TableRow[T]>,
): RowChange => ({ table, op: ROW_CHANGE_OP.Update, id, patch });

const wholeRow = <T extends TableName>(op: string, table: T, row: TableRow[T]): RowChange =>
  ({ table, op, id: (row as StoredRow)[TABLE_KEY[table]], row }) as RowChange;

/** A row that is not there yet. */
export const insertRow = <T extends TableWith<typeof ROW_CHANGE_OP.Insert>>(
  table: T,
  row: TableRow[T],
): RowChange => wholeRow(ROW_CHANGE_OP.Insert, table, row);

/** The whole row, over the one with its key. */
export const upsertRow = <T extends TableWith<typeof ROW_CHANGE_OP.Upsert>>(
  table: T,
  row: TableRow[T],
): RowChange => wholeRow(ROW_CHANGE_OP.Upsert, table, row);

export const deleteRow = (
  table: TableWith<typeof ROW_CHANGE_OP.Delete>,
  id: string,
): RowChange => ({ table, op: ROW_CHANGE_OP.Delete, id });

/** The values a patch is about to overwrite: the payload of a same-kind inverse. */
export const previousValues = <T extends object, P extends Partial<T>>(row: T, patch: P): P =>
  Object.fromEntries(Object.keys(patch).map((key) => [key, row[key as keyof T]])) as P;
