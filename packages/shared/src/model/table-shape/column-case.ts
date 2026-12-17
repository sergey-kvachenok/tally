// camelCase row fields <-> snake_case columns: the one spelling rule of every table shape, on the
// phone (SQLite) and on the server (Postgres) alike.

export const snakeOf = (key: string): string => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
export const camelOf = (column: string): string =>
  column.replace(/_([a-z0-9])/g, (_whole, c: string) => c.toUpperCase());
/** A snake_case table name as a PascalCase constant key: user_settings -> UserSettings. */
export const pascalOf = (name: string): string => {
  const camel = camelOf(name);
  return camel.charAt(0).toUpperCase() + camel.slice(1);
};
