import type { SentCommand } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

// A row change read back from the outbox: its table is text until it is one the phone knows.

export type SentChange = SentCommand['changes'][number];
export type KnownChange = SentChange & { readonly table: TableName };

export const isOfKnownTable = (change: SentChange): change is KnownChange =>
  Object.values(TABLE_NAME).some((name) => name === change.table);
