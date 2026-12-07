// "Start new" whose discard the server refused because phone B wrote in the old workout later
// (no done set yet), then undone (decisions/commands.md): the start that replaces the old
// workout deletes it, the undo leaves no running workout (never two), and B's set logged
// afterwards brings the old workout back into history. Server and shared twin agree.
import { makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { accountTwin, addAccount, serverRefusal } from './command-pair';
import { logSetPayload, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';
import {
  A,
  ACCOUNT,
  B,
  BASE,
  C,
  K,
  S1,
  W,
  W2,
  on,
  replay,
  restoreOn,
  workouts,
} from './start-new-scenario';

const W3 = testUuid(12);
const start = (id: string, n: number) =>
  makeCommand(K.StartWorkout, { ...startWorkoutPayload(id, testIsoAt(n)), replaces: W }, on(A, n));

describe('"Start new" after a later write on another phone, then undo', () => {
  it('the old workout goes, the undo leaves none running, a later set brings it back', async () => {
    const db = await SchemaDb.create();
    try {
      await addAccount(db, ACCOUNT);
      const [b, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
      for (const model of [b, twin]) replay(model, BASE);
      await db.applyCommands(ACCOUNT.userId, BASE);
      const restore = restoreOn(b, S1);
      const edit = makeCommand(
        K.EditSet,
        { setId: S1, workoutExerciseId: C, reps: 4, restore },
        on(B, 210),
      );
      const fromA = [
        makeCommand(K.DiscardWorkout, { workoutId: W }, on(A, 200)),
        start(W2, 201),
        start(W3, 202),
        makeCommand(K.DiscardWorkout, { workoutId: W2 }, on(A, 203)),
      ];
      const log = makeCommand(
        K.LogSet,
        { ...logSetPayload(S1, testIsoAt(220)), workoutExerciseId: C, restore },
        on(B, 220),
      );
      const expected = [[null], ['written_later', null, 'active_workout_exists', null], [null]];
      for (const [i, batch] of [[edit], fromA, [log]].entries()) {
        const { results } = await db.applyCommands(ACCOUNT.userId, batch);
        expect(results.map(serverRefusal)).toEqual(replay(twin, batch));
        expect(results.map(serverRefusal)).toEqual(expected[i]);
        if (batch === fromA) expect(await workouts(db)).toEqual([]);
      }
      expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
      const rows = await workouts(db);
      expect(rows.map((row) => [row.id, row.finish_kind, row.finished_at?.toISOString()])).toEqual([
        [W, 'auto', testIsoAt(220)],
      ]);
    } finally {
      await db.close();
    }
  });
});
