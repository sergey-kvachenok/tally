/** Why the database of the phone is not opened, or is used no more. */
export const DATABASE_REFUSAL = {
  /** A newer version of the app wrote it: this one does not know its tables. */
  Newer: 'newer',
  /** SQLite cannot read it, or found it broken. */
  Damaged: 'damaged',
} as const;
export type DatabaseRefusal = (typeof DATABASE_REFUSAL)[keyof typeof DATABASE_REFUSAL];

/** The database is left as it is: nothing is written to it, and no empty one takes its place. */
export class DatabaseRefused extends Error {
  readonly reason: DatabaseRefusal;

  constructor(reason: DatabaseRefusal, detail: string, cause?: unknown) {
    super(`the database is ${reason}: ${detail}`, { cause });
    this.name = 'DatabaseRefused';
    this.reason = reason;
  }
}
