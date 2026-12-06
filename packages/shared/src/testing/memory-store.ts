import { mergeRowChange, type StoredRow } from '../commands/apply/merge-row-change';
import type { TableRow } from '../commands/apply/read-model';
import type { RowChange } from '../commands/apply/row-change';
import { TABLE_NAME, type TableName } from '../model/table-name';
import { type DomainState, domainStateOf } from './domain-state';

/** Initial rows per table for createMemoryModel. */
export type MemorySeed = { readonly [T in TableName]?: readonly TableRow[T][] };

export type MemoryStore = {
  rows<T extends TableName>(table: T): readonly TableRow[T][];
  one<T extends TableName>(table: T, id: string): TableRow[T] | null;
  /** Writes the changes with the production LWW rule (mergeRowChange). */
  commit(changes: readonly RowChange[]): void;
  domainState(): DomainState;
};

const keyOf = (table: TableName, row: StoredRow): string =>
  String(table === TABLE_NAME.UserSettings ? row.userId : row.id);

/** Tables as maps keyed by primary key (user_settings: userId). */
export const createMemoryStore = (seed: MemorySeed): MemoryStore => {
  const store = new Map<TableName, Map<string, StoredRow>>();
  for (const name of Object.values(TABLE_NAME)) {
    const rows: readonly StoredRow[] = seed[name] ?? [];
    store.set(name, new Map(rows.map((row) => [keyOf(name, row), row])));
  }
  const table = (name: TableName): Map<string, StoredRow> =>
    store.get(name) ?? new Map<string, StoredRow>();
  return {
    rows: <T extends TableName>(name: T) => [...table(name).values()] as unknown as TableRow[T][],
    one: <T extends TableName>(name: T, id: string) =>
      (table(name).get(id) as TableRow[T] | undefined) ?? null,
    commit: (changes) => {
      for (const change of changes) {
        const next = mergeRowChange(table(change.table).get(change.id), change);
        if (next === undefined) table(change.table).delete(change.id);
        else table(change.table).set(change.id, next);
      }
    },
    domainState: () => domainStateOf(store),
  };
};
