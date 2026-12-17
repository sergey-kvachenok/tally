import { commandEnvelopeSchema } from '@tally/shared/commands';
import { columnNamesOf } from '@tally/shared/model';
import { z } from 'zod';

import type { IndexSpec } from './ddl';

// The outbox: its row schema (the owner of its shape: the DDL is generated from it) and the
// names its queries use, derived from that schema.

export const OUTBOX_TABLE = 'outbox';

/**
 * One unconfirmed command; the full envelope travels as JSON (audit shape). A rule refusal marks
 * a command with its reason instead of removing it.
 */
export const outboxRowSchema = commandEnvelopeSchema
  .pick({ commandId: true, kind: true, clientTs: true })
  .extend({ envelope: z.string(), refusalReason: z.string().nullable() });

export const OUTBOX_COLUMN = columnNamesOf(outboxRowSchema);

const C = OUTBOX_COLUMN;

/** The order the outbox is sent in: clientTs, then command id (its index follows it). */
const OUTBOX_SEND_COLUMNS: readonly string[] = [C.clientTs, C.commandId];
export const OUTBOX_SEND_ORDER = OUTBOX_SEND_COLUMNS.join(', ');

/** The phone's indexes: a policy of their own, declared over the derived column names. */
export const LOCAL_INDEXES: readonly IndexSpec[] = [
  { name: 'outbox_order_idx', table: OUTBOX_TABLE, columns: OUTBOX_SEND_COLUMNS, unique: false },
];
