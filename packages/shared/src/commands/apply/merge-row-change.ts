import { ROW_CHANGE_OP, type RowChange } from './row-change';

// The last-write-wins rule every consumer of RowChange applies (decisions/offline.md):
// a change writes only its own fields, whatever its age, and the row's clocks only move
// forward, so an older command never rolls back newer values or the newer clock.

export type StoredRow = Readonly<Record<string, unknown>>;

/** Row clocks compared with RowChange.clientTs; only the ones the row has are touched. */
export const LWW_CLOCK_FIELDS = ['clientTs', 'updatedAt'] as const;

const laterOf = (a: unknown, b: string): unknown =>
  typeof a === 'string' && Date.parse(a) >= Date.parse(b) ? a : b;

/** Clocks a change sets itself that still never move back (workouts.lifecycleTs). */
export const MONOTONIC_FIELDS = ['lifecycleTs'] as const;

const advanceClocks = (row: StoredRow, clientTs: string, before?: StoredRow): StoredRow => {
  const next: Record<string, unknown> = { ...row };
  for (const field of LWW_CLOCK_FIELDS) {
    if (field in next) next[field] = laterOf(next[field], clientTs);
  }
  for (const field of MONOTONIC_FIELDS) {
    const old = before?.[field];
    if (typeof old === 'string' && typeof next[field] === 'string') {
      next[field] = laterOf(next[field], old);
    }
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
        : advanceClocks(
            { ...current, ...change.row, ...ownClocks(current) },
            change.clientTs,
            current,
          );
    case ROW_CHANGE_OP.Update:
      return current === undefined
        ? undefined
        : advanceClocks({ ...current, ...change.patch }, change.clientTs, current);
  }
};

/** An upsert over an existing row keeps its createdAt and never moves its clocks back. */
const ownClocks = (row: StoredRow): StoredRow =>
  Object.fromEntries(
    Object.entries(row).filter(
      ([key]) => key === 'createdAt' || (LWW_CLOCK_FIELDS as readonly string[]).includes(key),
    ),
  );
