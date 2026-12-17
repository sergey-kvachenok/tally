import { ROW_CLOCK_FIELDS, ROW_CREATED_FIELD } from '../../model/row-fields';
import { ROW_CHANGE_OP, type RowChange } from './row-change';

// The last-write-wins rule every consumer of RowChange applies (decisions/offline.md):
// a change writes only its own fields, whatever its age, and the row's clocks only move
// forward, so an older command never rolls back newer values or the newer clock.

export type StoredRow = Readonly<Record<string, unknown>>;

const laterOf = (a: unknown, b: string): unknown =>
  typeof a === 'string' && Date.parse(a) >= Date.parse(b) ? a : b;

/** The row clocks (ROW_CLOCK_FIELDS) compared with RowChange.clientTs; only the ones the row has. */
const advanceClocks = (row: StoredRow, clientTs: string): StoredRow => {
  const next: Record<string, unknown> = { ...row };
  for (const field of ROW_CLOCK_FIELDS) {
    if (field in next) next[field] = laterOf(next[field], clientTs);
  }
  return next;
};

/**
 * The row after one change; undefined = the row does not exist. An update of a missing row
 * changes nothing (the row was deleted by a newer command or never reached this store).
 */
export const mergeRowChange = (
  current: StoredRow | undefined,
  change: RowChange,
): StoredRow | undefined => {
  switch (change.op) {
    case ROW_CHANGE_OP.Delete:
      return undefined;
    case ROW_CHANGE_OP.Upsert:
      return current === undefined
        ? advanceClocks(change.row, change.clientTs)
        : advanceClocks({ ...current, ...change.row, ...ownClocks(current) }, change.clientTs);
    case ROW_CHANGE_OP.Update:
      return current === undefined
        ? undefined
        : advanceClocks({ ...current, ...change.patch }, change.clientTs);
  }
};

/** An upsert over an existing row keeps its createdAt and never moves its clocks back. */
const ownClocks = (row: StoredRow): StoredRow =>
  Object.fromEntries(
    Object.entries(row).filter(
      ([key]) => key === ROW_CREATED_FIELD || (ROW_CLOCK_FIELDS as readonly string[]).includes(key),
    ),
  );
