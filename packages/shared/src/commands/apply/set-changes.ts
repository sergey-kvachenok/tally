import type { PlannedSet } from '../../model/exercise';
import type { TABLE_NAME } from '../../model/row-change-tables';
import type { Command } from '../command';
import type { TableRow } from './read-model';
import type { RowChange } from './row-change';
import { deleteRow, upsertRow } from './row-change-builders';

type SetTable = typeof TABLE_NAME.ExerciseSets | typeof TABLE_NAME.ExerciseEditSets;

type PlacedSet = PlannedSet & { readonly position: number };

/** The sets of a form: the place of each is its place in the list. */
export const placed = (sets: readonly PlannedSet[]): readonly PlacedSet[] =>
  sets.map((set, position) => ({ ...set, position }));

/**
 * The `sets` as whole rows, changed or not, and those of the `stored` ones that are not among them
 * gone. `parent` is what a row says of whose set it is.
 */
export const setChanges = <T extends SetTable>(
  table: T,
  parent: Omit<TableRow[T], keyof PlacedSet>,
  { sets, stored }: { readonly sets: readonly PlacedSet[]; readonly stored: readonly PlannedSet[] },
  command: Command,
): readonly RowChange[] => {
  const kept = new Set(sets.map(({ id }) => id));
  return [
    ...stored.filter(({ id }) => !kept.has(id)).map(({ id }) => deleteRow(table, id, command)),
    ...sets.map((set) =>
      // The fields of the parent, of a planned set and the place are the whole row of either table.
      upsertRow(table, { ...set, ...parent } as unknown as TableRow[T], command),
    ),
  ];
};
