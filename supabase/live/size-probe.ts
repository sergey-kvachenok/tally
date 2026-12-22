import {
  OUTBOX_BATCH_BODY_BYTES,
  OUTBOX_BATCH_SIZE,
} from '../../apps/mobile/src/lib/sync/constants';
import { CALL_FAILURE } from '../../apps/mobile/src/lib/sync/server-call';
import { HTTP_STATUS } from '../../apps/mobile/src/lib/sync/http-status';
import { COMMAND_RESULT, type CommandOutcome } from '@tally/shared/commands';
import { testIsoAt } from '@tally/shared/testing';
import { z } from 'zod';

import { sqlLiteral } from '../schema/sql-text';
import { settingsCommand } from '../tests/write-path';
import { CheckError, expect, printableCode } from './check-error';
import { type LiveAccount, readOutcomes } from './live-account';
import type { ProjectSql } from './project-sql';

// How large a request the REST route takes, and how long the largest batch the phone could build
// runs (docs/setup.md, "After the first deployment", item 8). Where the ceiling is, is recorded, not
// judged; only an accepted batch or the route's refusal of its size measures it, and the phone's own
// body size must pass.

/** Requests larger than the representative batch, in its sizes; the first refused one ends it. */
const LARGER_BY = [2, 4] as const;
const FIRST_COMMAND = 1_000;
const BYTES_PER_KIB = 1_024;

const roomSchema = z.tuple([z.object({ room: z.coerce.number().int().positive() })]);

/** A batch of OUTBOX_BATCH_SIZE commands, each exactly as large as the server's cap allows. */
const representativeBatch = async (account: LiveAccount, sql: ProjectSql) => {
  const { userId, deviceId } = account;
  const commands = Array.from({ length: OUTBOX_BATCH_SIZE }, (_, n) => {
    const envelope = { userId, deviceId, clientTs: testIsoAt(FIRST_COMMAND + n) };
    const command = settingsCommand(FIRST_COMMAND + n, { theme: 'night' }, envelope);
    return { ...command, payload: { ...command.payload, filler: '' } };
  });
  // The cap counts the canonical text of a command, which only the server writes; the commands
  // differ in fixed-width ids and times, so the room of one is the room of each.
  const rows = await sql.query(
    'the room a command has',
    `select public.cmd_max_envelope_bytes()
       - pg_catalog.octet_length(${sqlLiteral(JSON.stringify(commands[0]))}::jsonb::text) as room`,
  );
  const parsed = roomSchema.safeParse(rows);
  if (!parsed.success) throw new CheckError('expected: the room a command has, a positive number');
  const filler = 'x'.repeat(parsed.data[0].room);
  return commands.map((command) => ({ ...command, payload: { ...command.payload, filler } }));
};

/** One command over the size cap: the server reads the whole body and applies nothing of it. */
const refusedCommandOf = (bytes: number) => [{ filler: 'x'.repeat(bytes) }];

export const probeRequestSize = async (
  account: LiveAccount,
  sql: ProjectSql,
  print: (line: string) => void,
): Promise<void> => {
  /** Sends the commands and records the exchange; whether the route took them or their size not. */
  const probe = async (
    label: string,
    commands: readonly unknown[],
    result: CommandOutcome['result'],
  ): Promise<boolean> => {
    const call = await account.send(commands);
    const exchange = account.lastExchange();
    if (exchange === null) throw new CheckError(`expected: an answer to ${label}`);
    const isTooLarge =
      !call.ok && call.failure === CALL_FAILURE.Http && call.status === HTTP_STATUS.PayloadTooLarge;
    if (!call.ok && !isTooLarge) {
      const code = call.failure === CALL_FAILURE.Http ? printableCode(call.code) : 'none';
      throw new CheckError(
        `expected: ${label} to be taken or refused for its size (${call.failure}, ` +
          `status ${String(exchange.status)}, code ${code}, ${String(exchange.ms)} ms)`,
      );
    }
    if (call.ok) {
      const outcomes = readOutcomes(commands, call.data);
      expect(
        outcomes.length > 0 && outcomes.every((outcome) => outcome.result === result),
        `every answer to ${label} to be: ${result}`,
      );
    }
    const kib = Math.round(exchange.bytes / BYTES_PER_KIB);
    print(
      `recorded  ${label}, ${String(kib)} KiB: ${isTooLarge ? 'refused for its size' : 'taken'}, ` +
        `status ${String(exchange.status)}, ${String(exchange.ms)} ms`,
    );
    return call.ok;
  };

  expect(
    await probe(
      "the phone's body size",
      refusedCommandOf(OUTBOX_BATCH_BODY_BYTES),
      COMMAND_RESULT.Refused,
    ),
    "the route takes a request of the phone's own body size",
  );
  const batch = await representativeBatch(account, sql);
  const size = JSON.stringify(batch).length;
  let isTaken = await probe('the representative batch', batch, COMMAND_RESULT.Applied);
  for (const factor of LARGER_BY) {
    if (!isTaken) return;
    isTaken = await probe(
      `a request ${String(factor)} times that`,
      refusedCommandOf(size * factor),
      COMMAND_RESULT.Refused,
    );
  }
  if (isTaken) print('recorded  the ceiling is above the largest request sent');
};
