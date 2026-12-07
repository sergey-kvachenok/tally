// Phone B finishes the old workout while phone A taps "Start new" and then "Undo"
// (decisions/commands.md): last write wins on the workout row, so all three delivery orders
// (F S U, S F U, S U F) end alike, server and shared twin agree, and the later intent wins:
// B's finish when it is newer than A's undo, else the undo.
import type { Command } from '@tally/shared/commands';
import { inverseOf, makeCommand, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { CLOCK, accountTwin, addAccount, serverRefusal } from './command-pair';
import { finishWorkoutPayload, logSetPayload, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';
import { A, ACCOUNT, B, BASE, K, S1, W, W2, on, replay } from './start-new-scenario';

const ONLINE = [...BASE, makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(150)), on(A, 150))];
const start = makeCommand(
  K.StartWorkout,
  { ...startWorkoutPayload(W2, testIsoAt(201)), replaces: W },
  on(A, 201),
);
const undo = (() => {
  const phone = accountTwin(ACCOUNT);
  replay(phone, ONLINE);
  const result = inverseOf(phone.execute(start, CLOCK), on(A, 203));
  if (result === null) throw new Error('StartWorkout has an inverse');
  return result;
})();
const finishAt = (n: number) =>
  makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(n)), on(B, n));

const run = async (order: readonly Command[]) => {
  const db = await SchemaDb.create();
  try {
    await addAccount(db, ACCOUNT);
    const twin = accountTwin(ACCOUNT);
    replay(twin, ONLINE);
    await db.applyCommands(ACCOUNT.userId, ONLINE);
    for (const command of order) {
      const { results } = await db.applyCommands(ACCOUNT.userId, [command]);
      expect(results.map(serverRefusal)).toEqual(replay(twin, [command]));
    }
    const state = await serverDomainState(db, ACCOUNT.userId);
    expect(state).toEqual(twin.domainState());
    return { state, w: twin.getWorkout(W), w2: twin.getWorkout(W2) };
  } finally {
    await db.close();
  }
};

describe.each([
  ['before the start', 190, 'running'],
  ['between start and undo', 202, 'running'],
  ['after the undo', 210, 'finished'],
] as const)('B finishes %s', (_, n, end) => {
  it('every delivery order ends alike; the later intent wins', async () => {
    const f = finishAt(n);
    const runs = [
      await run([f, start, undo]),
      await run([start, f, undo]),
      await run([start, undo, f]),
    ];
    for (const other of runs.slice(1)) expect(other.state).toEqual(runs[0]?.state);
    const { w, w2 } = runs[0] ?? { w: null, w2: null };
    expect(w2).toBeNull();
    expect(w?.finishedAt === null ? 'running' : 'finished').toBe(end);
    if (end === 'finished')
      expect(w).toMatchObject({ finishKind: 'manual', finishedAt: testIsoAt(n) });
  });
});
