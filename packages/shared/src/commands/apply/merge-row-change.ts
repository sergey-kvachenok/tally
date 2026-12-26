import { ROW_CLOCK_FIELDS } from '../../model/row-fields';
import { ROW_CHANGE_OP, type RowWrite } from './row-change';

// The rule every store applies to a RowWrite: a change writes only its own fields, and the row's
// clocks say when it was written.

export type StoredRow = Readonly<Record<string, unknown>>;

/** The row clocks (ROW_CLOCK_FIELDS) of a row written at `at`. */
const clocksAt = (at: string): StoredRow =>
  Object.fromEntries(ROW_CLOCK_FIELDS.map((field) => [field, at]));

/**
 * The row after one change written at `at`; undefined = the row does not exist. An update of a missing
 * row changes nothing.
 */
export const mergeRowChange = (
  current: StoredRow | undefined,
  change: RowWrite,
  at: string,
): StoredRow | undefined => {
  switch (change.op) {
    case ROW_CHANGE_OP.Delete:
      return undefined;
    case ROW_CHANGE_OP.Upsert:
      return { ...current, ...change.row, ...clocksAt(at) };
    case ROW_CHANGE_OP.Update:
      return current === undefined ? undefined : { ...current, ...change.patch, ...clocksAt(at) };
  }
};
