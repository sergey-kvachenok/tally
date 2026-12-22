// Generated from the SQL allowlist (cmd_row_change_tables), the primary keys and the foreign keys
// to auth.users of the replayed migrations. Never edit by hand.

export const TABLE_NAME = {
  UserSettings: 'user_settings',
} as const;

export const TABLE_KEY = {
  user_settings: 'userId',
} as const;

export const TABLE_OWNER = {
  user_settings: 'userId',
} as const;

export const TABLE_OPS = {
  user_settings: ['update'],
} as const;
