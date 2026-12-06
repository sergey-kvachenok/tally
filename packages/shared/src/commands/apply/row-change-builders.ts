import type { TableName } from '../../model/table-name';
import type { Command, InverseCommand } from '../command';
import type { RefusalReason } from '../refusal';
import type { ApplyRefusal, ApplySuccess, Clock } from './apply-result';
import type { TableRow } from './read-model';
import { ROW_CHANGE_OP, type RowChange } from './row-change';

// Builders every applier uses, so the change shape is written once. The casts only widen a
// table-specific change to the RowChange union (TypeScript cannot correlate a generic table).

export const refuse = (refusal: RefusalReason): ApplyRefusal => ({ ok: false, refusal });

export const applied = (changes: readonly RowChange[], inverse?: InverseCommand): ApplySuccess =>
  inverse === undefined ? { ok: true, changes } : { ok: true, changes, inverse };

export const upsertRow = <T extends TableName>(
  table: T,
  row: TableRow[T] & { readonly id: string },
  command: Command,
): RowChange =>
  ({ table, op: ROW_CHANGE_OP.Upsert, id: row.id, row, clientTs: command.clientTs }) as RowChange;

export const updateRow = <T extends TableName>(
  table: T,
  id: string,
  patch: Partial<TableRow[T]>,
  command: Command,
): RowChange => ({ table, op: ROW_CHANGE_OP.Update, id, patch, clientTs: command.clientTs });

export const deleteRow = (table: TableName, id: string, command: Command): RowChange => ({
  table,
  op: ROW_CHANGE_OP.Delete,
  id,
  clientTs: command.clientTs,
});

/** Clock columns of a row the command creates: server clocks from the clock, LWW from clientTs. */
export const newRowClocks = (command: Command, clock: Clock) => {
  const now = clock().toISOString();
  return { createdAt: now, updatedAt: now, clientTs: command.clientTs };
};

/** The values a patch is about to overwrite: the payload of a same-kind inverse. */
export const previousValues = <T extends object, P extends Partial<T>>(row: T, patch: P): P =>
  Object.fromEntries(Object.keys(patch).map((key) => [key, row[key as keyof T]])) as P;

/** True when timestamp a is strictly later than b (ISO strings with any offset). */
export const isLater = (a: string, b: string): boolean => Date.parse(a) > Date.parse(b);
