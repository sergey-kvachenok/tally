// Batches of one user never interleave (one advisory lock per user in apply_commands), cards
// keep positions 0..n-1 when two phones add at one place at once, and merged_into is written
// by the command layer only.
import { COMMAND_KIND } from '@tally/shared/commands';
import {
  TEST_ID,
  addExercisePayload,
  makeCommand,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addAccount, at } from './command-pair';
import { startWorkoutPayload } from './command-payloads';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const U = TEST_ID.User;
const [D1, D2] = [TEST_ID.Device, TEST_ID.OtherDevice];
const W = TEST_ID.Workout;
const LOW_32_BITS = 4_294_967_295;

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await addAccount(db, { userId: U, deviceIds: [D1, D2], exerciseId: TEST_ID.Exercise });
  await db.applyCommands(U, [
    makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(100)), at(100)),
  ]);
});
afterAll(() => db.close());

describe('batches of one user', () => {
  it('apply_commands holds the user lock while it applies', async () => {
    const [key] = await db.admin<{ key: string }>(
      'select public.cmd_user_lock_key($1)::text as key',
      [U],
    );
    const rows = await db.as<{ locked: boolean }>(
      U,
      `select exists (select 1 from pg_locks l where l.locktype = 'advisory' and l.granted
         and l.objid::bigint = ($2::bigint & ${String(LOW_32_BITS)})
         and l.classid::bigint = (($2::bigint >> 32) & ${String(LOW_32_BITS)})) as locked
       from (select public.apply_commands($1::jsonb) as r offset 0) x`,
      [JSON.stringify([]), key?.key],
    );
    expect(rows).toEqual([{ locked: true }]);
  });

  it('two phones adding at one place at once keep the cards at 0..n-1', async () => {
    const add = (card: string, device: string, n: number) =>
      makeCommand(K.AddExercise, addExercisePayload(card, 0), { ...at(n), deviceId: device });
    const [first, second] = await Promise.all([
      db.applyCommands(U, [add(testUuid(26), D1, 200), add(testUuid(27), D1, 201)]),
      db.applyCommands(U, [add(testUuid(28), D2, 202), add(testUuid(29), D2, 203)]),
    ]);
    expect([...first.results, ...second.results].every((r) => r.result === 'applied')).toBe(true);
    const cards = await db.admin<{ position: number }>(
      'select position from public.workout_exercises where workout_id = $1 order by position',
      [W],
    );
    expect(cards.map((row) => row.position)).toEqual([0, 1, 2, 3]);
  });
});

describe('merged_into', () => {
  it('a client cannot write it directly; other fields stay writable', async () => {
    const other = testUuid(36);
    await db.admin(
      `insert into public.user_exercises (id, user_id, name, type, step_kg, step_lb, client_ts)
       values ($1, $2, 'Row', 'weight_reps', 2.5, 5, $3)`,
      [other, U, testIsoAt(0)],
    );
    await expect(
      db.as(U, 'update public.user_exercises set merged_into = $2 where id = $1', [
        other,
        TEST_ID.Exercise,
      ]),
    ).rejects.toThrow(/merged_into/);
    await expect(
      db.as(
        U,
        `insert into public.user_exercises (id, user_id, name, type, step_kg, step_lb, merged_into, client_ts)
         values ($1, $2, 'Dup', 'weight_reps', 2.5, 5, $3, $4)`,
        [testUuid(37), U, other, testIsoAt(0)],
      ),
    ).rejects.toThrow(/merged_into/);
    await db.as(U, 'update public.user_exercises set step_kg = 1 where id = $1', [other]);
  });
});
