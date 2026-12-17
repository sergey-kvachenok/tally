import { commandEnvelopeSchema } from '@tally/shared/commands';
import { z } from 'zod';

import { columnNamesOf } from './column-spec';
import { index } from './ddl';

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
export const OUTBOX_SEND_ORDER = `${C.clientTs}, ${C.commandId}`;

/** The phone's indexes: a policy of their own, built from the derived column names. */
export const LOCAL_INDEXES: readonly string[] = [
  index('outbox_order_idx', OUTBOX_TABLE, OUTBOX_SEND_ORDER),
];
