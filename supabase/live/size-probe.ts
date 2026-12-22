import {
  OUTBOX_BATCH_BODY_BYTES,
  OUTBOX_BATCH_SIZE,
} from '../../apps/mobile/src/lib/sync/constants';
import { testIsoAt } from '@tally/shared/testing';

import { sqlLiteral } from '../schema/sql-text';
import { settingsCommand } from '../tests/write-path';
import type { LiveAccount } from './live-account';
import type { ProjectSql } from './project-sql';

// How large a request the REST route takes, and how long the largest batch the phone could build
// runs (docs/setup.md, "After the first deployment", item 8). Recorded, not judged, but for the
// phone's own body size, which must pass.

/** Requests larger than the representative batch, in its sizes; the first refused one ends it. */
const LARGER_BY = [2, 4] as const;
const FIRST_COMMAND = 1_000;
const BYTES_PER_KIB = 1_024;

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
  const [row] = await sql.query(
    'the room a command has',
    `select public.cmd_max_envelope_bytes()
       - pg_catalog.octet_length(${sqlLiteral(JSON.stringify(commands[0]))}::jsonb::text) as room`,
  );
  const filler = 'x'.repeat(Number(row?.room));
  return commands.map((command) => ({ ...command, payload: { ...command.payload, filler } }));
};

/** One command over the size cap: the server reads the whole body and applies nothing of it. */
const refusedCommandOf = (bytes: number) => [{ filler: 'x'.repeat(bytes) }];

export const probeRequestSize = async (
  account: LiveAccount,
  sql: ProjectSql,
  print: (line: string) => void,
): Promise<void> => {
  /** Sends the commands, records the exchange and gives the size the route took, or null. */
  const probe = async (label: string, commands: readonly unknown[]): Promise<number | null> => {
    const call = await account.send(commands);
    const exchange = account.lastExchange();
    if (exchange === null) {
      print(`recorded  ${label}: no answer`);
      return null;
    }
    const kib = Math.round(exchange.bytes / BYTES_PER_KIB);
    const code = !call.ok && call.failure === 'http' ? `, code ${call.code}` : '';
    const answer = `status ${String(exchange.status)}${code}, ${String(exchange.ms)} ms`;
    print(`recorded  ${label}, ${String(kib)} KiB: ${answer}`);
    return call.ok ? exchange.bytes : null;
  };

  if ((await probe("the phone's body size", refusedCommandOf(OUTBOX_BATCH_BODY_BYTES))) === null) {
    throw new Error("the route refuses a request of the phone's own body size");
  }
  const batch = await representativeBatch(account, sql);
  const size = JSON.stringify(batch).length;
  let accepted = await probe('the representative batch', batch);
  for (const factor of LARGER_BY) {
    if (accepted === null) return;
    accepted = await probe(
      `a request ${String(factor)} times that`,
      refusedCommandOf(size * factor),
    );
  }
  if (accepted !== null) print('recorded  the ceiling is above the largest request sent');
};
