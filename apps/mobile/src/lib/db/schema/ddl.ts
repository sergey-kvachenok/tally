// DDL builders for the local SQLite mirror. Table and column names are the server's
// (snake_case) so sync maps rows one to one; types follow SQLite affinity: uuid / timestamptz /
// text -> TEXT, integer / boolean -> INTEGER (0/1), numeric -> REAL.

export const plainTable = (name: string, body: string): string =>
  `CREATE TABLE IF NOT EXISTS ${name} (\n${body}\n);`;

export const index = (name: string, tableName: string, columns: string): string =>
  `CREATE INDEX IF NOT EXISTS ${name} ON ${tableName} (${columns});`;
