// How the server's generators write a value or a name into SQL text: the one rule of each.

/** A SQL string literal: the text in single quotes, a quote doubled. */
export const sqlLiteral = (value: string): string => `'${value.replaceAll("'", "''")}'`;

/** A quoted SQL identifier: any name, a reserved word included, a double quote doubled. */
export const quotedIdentifier = (name: string): string => `"${name.replaceAll('"', '""')}"`;
