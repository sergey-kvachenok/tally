import {
  type Clock,
  type Command,
  commandEnvelopeSchema,
  deletedRowsOf,
  narrowCommand,
  type ReadModel,
} from '@tally/shared/commands';
import { COMMAND_RESULT, PHONE_ONLY_TABLES } from '@tally/shared/model';
import { z } from 'zod';

import { applyLocally } from '../db/apply-locally';
import type { LocalDb } from '../db/local-db';
import { HELD_BY, readHeldTouched } from '../db/outbox';
import { deferRow } from '../db/pull-deferred';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import type { AppStore } from '../store/app-store';
import { projectInto } from '../store/store-writes';

// A command_log insert from another device (Realtime): its audit envelope runs through the
// same local applier as dispatch. Refused rows and our own device are ignored; whatever
// cannot be applied here (unknown kind, local refusal, unreadable row, a row the quarantine
// holds: the pull skips and defers it) asks for a pull. A local refusal also defers the rows
// the command deleted on the server (deletedRowsOf): the deferred retry fetches them by id
// and deletes the ones the server no longer has, because table pulls never see a deleted
// row (decisions/offline.md).

export const commandLogInsertSchema = z.object({
  device_id: z.string(),
  result: z.enum(COMMAND_RESULT),
  payload: z.unknown(),
});

export const FOREIGN_OUTCOME = {
  Applied: 'applied',
  Ignored: 'ignored',
  NeedsPull: 'needs_pull',
} as const;
export type ForeignOutcome = (typeof FOREIGN_OUTCOME)[keyof typeof FOREIGN_OUTCOME];

export type ForeignDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly userId: string;
  readonly deviceId: string;
  readonly clock: Clock;
};

/** The rows the refused command deleted on the server, fetched again by id later. */
const deferDeletedRows = (deps: ForeignDeps, model: ReadModel, command: Command): void => {
  const rows = deletedRowsOf(model, command).filter(({ table }) => !PHONE_ONLY_TABLES.has(table));
  deps.db.transaction(() => {
    for (const { table, id } of rows) deferRow(deps.db, { table, id, clientTs: command.clientTs });
  });
};

export const applyForeignCommand = (deps: ForeignDeps, record: unknown): ForeignOutcome => {
  const row = commandLogInsertSchema.safeParse(record);
  if (!row.success) return FOREIGN_OUTCOME.NeedsPull;
  if (row.data.result !== COMMAND_RESULT.Applied || row.data.device_id === deps.deviceId) {
    return FOREIGN_OUTCOME.Ignored;
  }
  const envelope = commandEnvelopeSchema.safeParse(row.data.payload);
  if (!envelope.success) return FOREIGN_OUTCOME.NeedsPull;
  const narrowed = narrowCommand(envelope.data);
  if (!narrowed.ok) return FOREIGN_OUTCOME.NeedsPull;
  const model = createSqliteReadModel(deps.db, deps.userId);
  const quarantined = readHeldTouched(deps.db, HELD_BY.Quarantined);
  const result = applyLocally(deps.db, model, narrowed.command, deps.clock, undefined, quarantined);
  if (!result.ok) {
    deferDeletedRows(deps, model, narrowed.command);
    return FOREIGN_OUTCOME.NeedsPull;
  }
  projectInto(deps.store, model, { history: true });
  return FOREIGN_OUTCOME.Applied;
};
