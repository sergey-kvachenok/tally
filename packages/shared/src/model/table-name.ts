// Names of the state tables written by commands (RowChange.table). The list grows with the
// step that adds a command writing another table.

export const TABLE_NAME = {
  UserSettings: 'user_settings',
  UiEvents: 'ui_events',
} as const;
export type TableName = (typeof TABLE_NAME)[keyof typeof TABLE_NAME];
