// "Undo" of "Start new" (decisions/commands.md): the inverse DiscardWorkout carries the
// replaced workout whole, so the old workout runs again with the same content, the new one is
// gone and exactly one workout is active, also when phone B's set arrives before, between or
// after. Server and shared twin agree in every delivery order.
import type { Command } from '@tally/shared/commands';
import { inverseOf, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { CLOCK, accountTwin, addAccount, runBoth, serverRefusal } from './command-pair';
import { logSetPayload, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';
import { withPayload } from './refusal-base';
import {
  A,
  ACCOUNT,
  B,
  BASE,
  C,
  K,
  S1,
  S2,
  S3,
  W,
  W2,
  on,
  replay,
  restoreOn,
  workouts,
} from './start-new-scenario';

const NOTES: Command[] = [
  makeCommand(
    K.AddNote,
    { noteId: testUuid(71), workoutId: W, workoutExerciseId: null, text: 'Good day' },
    on(A, 103),
  ),
  makeCommand(
    K.AddNote,
    { noteId: testUuid(72), workoutId: W, workoutExerciseId: C, text: 'Seat 4' },
    on(A, 104),
  ),
];
const start = makeCommand(
  K.StartWorkout,
  { ...startWorkoutPayload(W2, testIsoAt(201)), replaces: W },
  on(A, 201),
);

const setup = async (online: Command[]) => {
  const db = await SchemaDb.create();
  await addAccount(db, ACCOUNT);
  const [phoneA, b, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
  const base = [...BASE, ...NOTES, ...online];
  for (const model of [phoneA, b, twin])
    expect(replay(model, base).every((r) => r === null)).toBe(true);
  await db.applyCommands(ACCOUNT.userId, base);
  const undo = inverseOf(phoneA.execute(start, CLOCK), on(A, 203));
  if (undo === null) throw new Error('StartWorkout has an inverse');
  return { db, b, twin, undo };
};

const deliver = async (
  db: SchemaDb,
  twin: ReturnType<typeof accountTwin>,
  batches: Command[][],
) => {
  for (const batch of batches) {
    const { results } = await db.applyCommands(ACCOUNT.userId, batch);
    expect(results.map(serverRefusal)).toEqual(replay(twin, batch));
    expect(results.every((r) => serverRefusal(r) === null)).toBe(true);
  }
  expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
  const active = (await workouts(db)).filter((row) => row.finished_at === null);
  expect(active.map((row) => row.id)).toEqual([W]);
};

describe('"Start new", then "Undo"', () => {
  it.each([
    ['without a done set (deleted, made again)', []],
    [
      'with a done set (finished, reopened)',
      [makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(150)), on(A, 150))],
    ],
  ])('%s: the old workout runs again as it was', async (_, online) => {
    const { db, twin, undo } = await setup(online);
    try {
      const before = await serverDomainState(db, ACCOUNT.userId);
      await deliver(db, twin, [[start], [undo]]);
      expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(before);
    } finally {
      await db.close();
    }
  });

  it.each([
    ['B before', 'b-a'],
    ['B between', 'a-b-a'],
    ['B after', 'a-b'],
  ])('phone B logs a set offline, %s: nothing is lost, the old workout runs', async (_, order) => {
    const { db, b, twin, undo } = await setup([]);
    try {
      const log = makeCommand(
        K.LogSet,
        { ...logSetPayload(S2, testIsoAt(210)), workoutExerciseId: C, restore: restoreOn(b, S2) },
        on(B, 210),
      );
      const batches =
        {
          'b-a': [[log], [start, undo]],
          'a-b-a': [[start], [log], [undo]],
          'a-b': [[start, undo], [log]],
        }[order] ?? [];
      await deliver(db, twin, batches);
      expect([S1, S2, S3].map((id) => twin.getSet(id)?.status)).toEqual([
        'pending',
        'done',
        'pending',
      ]);
      expect(twin.getWorkout(W2)).toBeNull();
      expect(twin.getNotesOfWorkout(W)).toHaveLength(2);
    } finally {
      await db.close();
    }
  });

  it('a snapshot note is skipped where B wrote one meanwhile, on both sides', async () => {
    const { db, b, twin, undo } = await setup([]);
    try {
      const log = makeCommand(
        K.LogSet,
        { ...logSetPayload(S2, testIsoAt(210)), workoutExerciseId: C, restore: restoreOn(b, S2) },
        on(B, 210),
      );
      const note = (id: number, card: string | null, n: number) =>
        makeCommand(
          K.AddNote,
          { noteId: testUuid(id), workoutId: W, workoutExerciseId: card, text: 'B' },
          on(B, n),
        );
      await deliver(db, twin, [[start], [log, note(93, null, 211), note(94, C, 212)], [undo]]);
      const notes = twin
        .getNotesOfWorkout(W)
        .map((n) => n.id)
        .sort();
      expect(notes).toEqual([testUuid(93), testUuid(94)]);
    } finally {
      await db.close();
    }
  });

  it('a malformed snapshot is refused on both sides', async () => {
    const { db, twin, undo } = await setup([]);
    try {
      await runBoth(db, twin, start);
      if (undo.kind !== K.DiscardWorkout || undo.payload.replaced === undefined) {
        throw new Error('the undo of "Start new" carries the replaced workout');
      }
      const bad = withPayload(undo, {
        workoutId: W2,
        replaced: { ...undo.payload.replaced, extra: 1 },
      });
      const { memory, server } = await runBoth(db, twin, bad);
      expect([memory, serverRefusal(server)]).toEqual(['invalid_payload', 'invalid_payload']);
    } finally {
      await db.close();
    }
  });
});
