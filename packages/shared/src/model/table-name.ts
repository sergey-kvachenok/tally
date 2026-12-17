// Names of the state tables written by commands (RowChange.table). The list grows with the
// step that adds a command writing another table.

export const TABLE_NAME = {
  UserSettings: 'user_settings',
} as const;
export type TableName = (typeof TABLE_NAME)[keyof typeof TABLE_NAME];

/** The row field each table is keyed by (RowChange.id holds its value). */
export const TABLE_KEY: Readonly<Record<TableName, string>> = {
  [TABLE_NAME.UserSettings]: 'userId',
};
