/** A text as SQL writes it: for a statement that is stored (a check, an index) and one that must match it. */
export const sqlText = (value: string): string => `'${value.replaceAll("'", "''")}'`;
