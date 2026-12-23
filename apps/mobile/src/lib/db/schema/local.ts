import { commandEnvelopeSchema } from '@tally/shared/commands';
import { columnNamesOf, ROW_SCHEMAS, TABLE_NAME } from '@tally/shared/model';
import { z } from 'zod';

import type { IndexSpec } from './ddl';

// The outbox: its row schema (the owner of its shape: the DDL is generated from it) and the
// names its queries use, derived from that schema.

export const OUTBOX_TABLE = 'outbox';

/** The fields of its command a row repeats in columns of their own; the envelope says the same. */
const repeatedFieldsSchema = commandEnvelopeSchema.pick({
  commandId: true,
  kind: true,
  clientTs: true,
});
export const OUTBOX_REPEATED_FIELDS = Object.keys(
  repeatedFieldsSchema.shape,
) as readonly (keyof typeof repeatedFieldsSchema.shape)[];

/**
 * One unconfirmed command: the command as it is sent (envelope and row changes) as JSON, its
 * place in dispatch order (`seq`, never reused: sync-meta.ts) and, once a rule refused it, the
 * reason, which marks it instead of removing it.
 */
export const outboxRowSchema = repeatedFieldsSchema.extend({
  seq: z.int32(),
  envelope: z.string(),
  refusalReason: z.string().nullable(),
});

/** What a send reads of a row: the command, and the fields it is checked against. */
export const outboxSentSchema = repeatedFieldsSchema.extend(
  outboxRowSchema.pick({ envelope: true }).shape,
);

export const OUTBOX_COLUMN = columnNamesOf(outboxRowSchema);

const C = OUTBOX_COLUMN;

/**
 * The order the outbox is sent in (decisions/offline.md, "Queue"): clientTs, then dispatch order;
 * its index follows it.
 */
const OUTBOX_SEND_COLUMNS: readonly string[] = [C.clientTs, C.seq];
export const OUTBOX_SEND_ORDER = OUTBOX_SEND_COLUMNS.join(', ');

const EDITS = columnNamesOf(ROW_SCHEMAS.exercise_edits);

/** The phone's indexes: a policy of their own, declared over the derived column names. */
export const LOCAL_INDEXES: readonly IndexSpec[] = [
  { name: 'outbox_order_idx', table: OUTBOX_TABLE, columns: OUTBOX_SEND_COLUMNS, unique: false },
  {
    // One row of edits per account and catalog exercise, as on the server.
    name: 'exercise_edits_exercise_idx',
    table: TABLE_NAME.ExerciseEdits,
    columns: [EDITS.userId, EDITS.exerciseSlug],
    unique: true,
  },
];
