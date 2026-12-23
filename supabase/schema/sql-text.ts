// How the server's generators write a value or a name into SQL text: the one rule of each.

/** A SQL string literal: the text in single quotes, a quote doubled. */
export const sqlLiteral = (value: string): string => `'${value.replaceAll("'", "''")}'`;

/** A quoted SQL identifier: any name, a reserved word included, a double quote doubled. */
export const quotedIdentifier = (name: string): string => `"${name.replaceAll('"', '""')}"`;

const HEX = 16;
const HEX_DIGITS = 4;

/** A SQL string literal of characters that are not to be seen in a file: each by its code. */
export const sqlEscapedLiteral = (value: string): string =>
  `E'${Array.from(
    { length: value.length },
    (_, at) => `\\u${value.charCodeAt(at).toString(HEX).padStart(HEX_DIGITS, '0')}`,
  ).join('')}'`;
