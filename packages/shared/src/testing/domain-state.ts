import {
  LWW_CLOCK_FIELDS,
  MONOTONIC_FIELDS,
  type StoredRow,
} from '../commands/apply/merge-row-change';
import { TABLE_NAME, type TableName } from '../model/table-name';

// "Same state" in tests: every table's rows without clocks, timestamps spelled as ISO UTC, in
// primary-key order. The memory model and the Postgres rows of the server suites both go
// through projectDomainState, so the two sides compare field for field.

/** Every table's rows without clocks, in key order: what "same state" means in tests. */
export type DomainState = Readonly<Record<TableName, readonly StoredRow[]>>;

/** Rows per table as read from either side, in any order and with clocks. */
export type DomainRows = Readonly<Partial<Record<TableName, readonly StoredRow[]>>>;

/**
 * LWW clocks plus createdAt (server clocks, now(), never match a client replay) and the
 * workout's lifecycle clock (moves forward by design, like clientTs;
 * supabase/tests/convergence-lifecycle-pairs compares it between the server and the twin).
 */
export const CLOCK_FIELDS: readonly string[] = [
  ...LWW_CLOCK_FIELDS,
  ...MONOTONIC_FIELDS,
  'createdAt',
];

/** Fields named *At are timestamps; Postgres spells them with an offset, the phone with Z. */
const TIMESTAMP_SUFFIX = 'At';

/** Primary key of a row (user_settings: userId). */
export const rowKeyOf = (table: TableName, row: StoredRow): string =>
  String(table === TABLE_NAME.UserSettings ? row.userId : row.id);

const projectValue = (key: string, value: unknown): unknown =>
  key.endsWith(TIMESTAMP_SUFFIX) && typeof value === 'string'
    ? new Date(value).toISOString()
    : value;

const projectRow = (row: StoredRow): StoredRow =>
  Object.fromEntries(
    Object.entries(row)
      .filter(([key]) => !CLOCK_FIELDS.includes(key))
      .map(([key, value]) => [key, projectValue(key, value)]),
  );

/**
 * Inverse round trips are equal field for field except the clocks: clientTs / updatedAt move
 * forward by design (last write wins), and createdAt is the server's now(), so comparing them
 * would forbid a correct undo and a server/client convergence check.
 */
export const projectDomainState = (rows: DomainRows): DomainState => {
  const state: Partial<Record<TableName, readonly StoredRow[]>> = {};
  for (const table of Object.values(TABLE_NAME)) {
    state[table] = [...(rows[table] ?? [])]
      .sort((a, b) => rowKeyOf(table, a).localeCompare(rowKeyOf(table, b)))
      .map(projectRow);
  }
  return state as DomainState;
};
