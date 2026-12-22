import { checkBatchPreconditions } from '@tally/shared/commands';
import { testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { CALL_FAILURE, type CallResult } from '../../apps/mobile/src/lib/sync/server-call';
import type { LiveAccount } from '../live/live-account';
import type { ProjectSql } from '../live/project-sql';
import { probeRequestSize } from '../live/size-probe';

// What counts as a measurement of the request ceiling: a batch the route took or refused for its
// size. Anything else fails the probe instead of ending it quietly.

const http = (status: number, code = ''): CallResult => ({
  ok: false,
  failure: CALL_FAILURE.Http,
  status,
  code,
  detail: 'a detail nobody prints',
});
const NETWORK: CallResult = { ok: false, failure: CALL_FAILURE.Network, detail: 'fetch failed' };
const NO_SESSION: CallResult = { ok: false, failure: CALL_FAILURE.NoSession, detail: 'none' };

const UNREAD = {
  index: 0,
  commandId: null,
  result: 'refused',
  refusalReason: 'invalid_payload',
  duplicate: false,
};

/** What the server answers a batch it took: the phone's commands applied, any other refused. */
const taken = (commands: readonly unknown[]): CallResult => {
  const batch = checkBatchPreconditions(commands);
  const applied = (batch.ok ? batch.commands : []).map(({ commandId }, index) => ({
    index,
    commandId,
    result: 'applied',
    refusalReason: null,
    duplicate: false,
  }));
  return { ok: true, data: { results: batch.ok ? applied : [UNREAD] } };
};

/** Probes a route that takes the phone's body size, then gives `later` to every other request. */
const probe = async (
  later: CallResult | null,
  room: readonly unknown[] = [{ room: '1' }],
  [nth, answer]: readonly [number, CallResult | null] = [0, null],
) => {
  let sent = 0;
  const lines: string[] = [];
  const account = {
    userId: testUuid(1),
    deviceId: testUuid(2),
    send: (commands: readonly unknown[]) => {
      sent += 1;
      if (sent === nth && answer !== null) return Promise.resolve(answer);
      return Promise.resolve(sent === 1 || later === null ? taken(commands) : later);
    },
    lastExchange: () => ({ bytes: 1_024, status: 200, body: '', ms: 1 }),
  } as unknown as LiveAccount;
  const sql: ProjectSql = {
    run: () => Promise.resolve(),
    query: () => Promise.resolve(room as Record<string, unknown>[]),
  };
  await probeRequestSize(account, sql, (line) => lines.push(line));
  return lines;
};

describe('the probe of the request size', () => {
  it('ends at the first request refused for its size', async () => {
    const lines = await probe(http(413));
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/refused for its size/);
  });

  it('says the ceiling was not reached when every request was taken', async () => {
    expect((await probe(null)).at(-1)).toMatch(/above the largest request sent/);
  });

  it.each([
    ['no answer', NETWORK],
    ['no session', NO_SESSION],
    ['another refusal', http(500, '57014')],
    ['an answer that is none', { ok: true, data: '<html>' } as const],
    ['a refused representative batch', { ok: true, data: { results: [UNREAD] } } as const],
  ])('fails for %s', async (_, answer) => {
    await expect(probe(answer)).rejects.toThrow(/representative batch|shared rules/);
  });

  it.each([1, 3])('fails when request %i is answered without an outcome', async (nth) => {
    const empty: CallResult = { ok: true, data: { results: [] } };
    await expect(probe(null, [{ room: '1' }], [nth, empty])).rejects.toThrow(/^expected: every/);
  });

  it.each([
    ['no row', []],
    ['a text', [{ room: 'x' }]],
    ['nothing left', [{ room: '0' }]],
  ])('fails when the room of a command is %s', async (_, room) => {
    await expect(probe(null, room)).rejects.toThrow(/room a command has/);
  });
});
