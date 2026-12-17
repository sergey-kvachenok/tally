import type { UiEvent } from '../../model/ui-event';
import type { UserSettings } from '../../model/user';
import type { TABLE_NAME } from '../../model/table-name';

/**
 * The synchronous lookups a pure applier needs. The phone implements it over SQLite, tests
 * over createMemoryModel. Rows are camelCase row-schema shapes.
 */
export type ReadModel = {
  /** The owner whose state this model holds (auth.uid() on the server). */
  readonly userId: string;
  getSettings(userId: string): UserSettings | null;
};

/** Row type of every table a command writes; RowChange is typed through it. */
export type TableRow = {
  [TABLE_NAME.UserSettings]: UserSettings;
  [TABLE_NAME.UiEvents]: UiEvent;
};
