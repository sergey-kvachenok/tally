import { ROW_CHANGE_OP, type RowWrite } from './row-change';

// The rule every store applies to a RowWrite: a change writes only its own fields, and
// a new row never takes the place of another one.

/** What the refusal of a new row over another begins with. */
export const ROW_EXISTS = 'a new row has the key of another one';

export type StoredRow = Readonly<Record<string, unknown>>;

/**
 * The row after one change; undefined = the row does not exist. An update of a missing
 * row changes nothing. A new row whose key is taken throws: what is there, a set that is done, say, would be
 * lost without a word.
 */
export const mergeRowChange = (
  current: StoredRow | undefined,
  change: RowWrite,
): StoredRow | undefined => {
  switch (change.op) {
    case ROW_CHANGE_OP.Delete:
      return undefined;
    case ROW_CHANGE_OP.Insert:
      if (current !== undefined) throw new Error(`${ROW_EXISTS}: ${change.table}`);
      return change.row;
    case ROW_CHANGE_OP.Upsert:
      return { ...current, ...change.row };
    case ROW_CHANGE_OP.Update:
      return current === undefined ? undefined : { ...current, ...change.patch };
  }
};
