import { ROW_CHANGE_OP, type RowWrite } from './row-change';

// The rule every store applies to a RowWrite: a change writes only its own fields.

export type StoredRow = Readonly<Record<string, unknown>>;

/**
 * The row after one change; undefined = the row does not exist. An update of a missing
 * row changes nothing.
 */
export const mergeRowChange = (
  current: StoredRow | undefined,
  change: RowWrite,
): StoredRow | undefined => {
  switch (change.op) {
    case ROW_CHANGE_OP.Delete:
      return undefined;
    case ROW_CHANGE_OP.Upsert:
      return { ...current, ...change.row };
    case ROW_CHANGE_OP.Update:
      return current === undefined ? undefined : { ...current, ...change.patch };
  }
};
