import { mergeRowChange, type StoredRow } from '../commands/apply/merge-row-change';
import type { TableRow } from '../commands/apply/read-model';
import type { RowWrite } from '../commands/apply/row-change';
import { TABLE_NAME, type TableName } from '../model/row-change-tables';
import { TEST_NOW } from './clock';
import { type DomainState, projectDomainState, rowKeyOf } from './domain-state';

/** Initial rows per table for createMemoryModel. */
export type MemorySeed = { readonly [T in TableName]?: readonly TableRow[T][] };

export type MemoryStore = {
  rows<T extends TableName>(table: T, ids?: readonly string[]): readonly TableRow[T][];
  one<T extends TableName>(table: T, id: string): TableRow[T] | null;
  /** Writes the changes with the production rule (mergeRowChange), at TEST_NOW unless told. */
  commit(changes: readonly RowWrite[], at?: string): void;
  domainState(): DomainState;
};

/** Tables as maps keyed by primary key (TABLE_KEY). */
export const createMemoryStore = (seed: MemorySeed): MemoryStore => {
  const store = new Map<TableName, Map<string, StoredRow>>();
  for (const name of Object.values(TABLE_NAME)) {
    const rows: readonly StoredRow[] = seed[name] ?? [];
    store.set(name, new Map(rows.map((row) => [rowKeyOf(name, row), row])));
  }
  const table = (name: TableName): Map<string, StoredRow> =>
    store.get(name) ?? new Map<string, StoredRow>();
  return {
    rows: <T extends TableName>(name: T, ids?: readonly string[]) =>
      [...table(name)]
        .filter(([id]) => ids === undefined || ids.includes(id))
        .map(([, row]) => row) as unknown as TableRow[T][],
    one: <T extends TableName>(name: T, id: string) =>
      (table(name).get(id) as TableRow[T] | undefined) ?? null,
    commit: (changes, at = TEST_NOW) => {
      for (const change of changes) {
        const next = mergeRowChange(table(change.table).get(change.id), change, at);
        if (next === undefined) table(change.table).delete(change.id);
        else table(change.table).set(change.id, next);
      }
    },
    domainState: () =>
      projectDomainState(
        Object.fromEntries([...store].map(([name, rows]) => [name, [...rows.values()]])),
      ),
  };
};
