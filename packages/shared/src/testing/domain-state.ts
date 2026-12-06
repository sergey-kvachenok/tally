import { LWW_CLOCK_FIELDS, type StoredRow } from '../commands/apply/merge-row-change';
import type { TableName } from '../model/table-name';

/** Every table's rows without clocks, in key order: what "same state" means in tests. */
export type DomainState = Readonly<Record<TableName, readonly StoredRow[]>>;

/** LWW clocks plus createdAt: server clocks (now()) never match a client replay. */
export const CLOCK_FIELDS: readonly string[] = [...LWW_CLOCK_FIELDS, 'createdAt'];

const withoutClocks = (row: StoredRow): StoredRow =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !CLOCK_FIELDS.includes(key)));

/**
 * Inverse round trips are equal field for field except the clocks: clientTs / updatedAt move
 * forward by design (last write wins), and createdAt is the server's now(), so comparing them
 * would forbid a correct undo and a server/client convergence check.
 */
export const domainStateOf = (
  store: ReadonlyMap<TableName, ReadonlyMap<string, StoredRow>>,
): DomainState => {
  const state: Partial<Record<TableName, readonly StoredRow[]>> = {};
  for (const [table, rows] of store) {
    state[table] = [...rows.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, row]) => withoutClocks(row));
  }
  return state as DomainState;
};
