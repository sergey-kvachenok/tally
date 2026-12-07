// The phone and the server weigh an envelope alike (decisions/commands.md): the UTF-8 bytes of
// its jsonb text. Whatever the phone accepts by size the server accepts; one byte over the cap
// is refused. Checked on the worst number and text shapes of a snapshot and on the undo of a
// removed card with many done sets and a long note.
import {
  COMMAND_KIND,
  type Command,
  ENVELOPE_BUDGET_BYTES,
  MAX_ENVELOPE_BYTES,
  envelopeBytes,
  fitsEnvelope,
} from '@tally/shared/commands';
import { NOTE_TEXT_MAX_LENGTH } from '@tally/shared/model';
import {
  addExercisePayload,
  inverseOf,
  makeCardSet,
  makeCommand,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CLOCK, accountTwin, addAccount, serverRefusal } from './command-pair';
import { startWorkoutPayload } from './command-payloads';
import { SchemaDb } from './harness';
import { A, ACCOUNT, K, W, W2, on } from './start-new-scenario';

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await addAccount(db, ACCOUNT);
  await db.applyCommands(ACCOUNT.userId, [
    makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(100)), on(A, 100)),
  ]);
});
afterAll(() => db.close());

const serverBytes = async (envelope: unknown): Promise<number> => {
  const rows = await db.admin<{ n: number }>('select octet_length($1::jsonb::text) as n', [
    JSON.stringify(envelope),
  ]);
  return rows[0]?.n ?? -1;
};

const TEXT = 'Quote " back \\ line\n tab\t ctl \u0001 Жим лёжа 💪 ';
/** Sets with the longest numbers the schemas allow, and texts that need escaping. */
const worstSets = (base: number, count: number) =>
  Array.from({ length: count }, (_, i) =>
    makeCardSet({
      id: testUuid(base + i),
      setNo: i + 1,
      status: 'done',
      weightKg: 99999.99,
      reps: 2147483647,
      inputValue: 0.01,
      rpe: 9.5,
      plannedWeightKg: 12345.67,
      plannedRestSec: 86399,
      doneAt: testIsoAt(150),
    }),
  );

describe('envelope bytes', () => {
  it('the phone measures exactly what the server measures', async () => {
    const card = addExercisePayload(testUuid(3000), 0, {
      sets: worstSets(3100, 19),
      note: { noteId: testUuid(3001), text: TEXT.repeat(60).slice(0, NOTE_TEXT_MAX_LENGTH) },
    });
    const twin = accountTwin(ACCOUNT);
    twin.execute(makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(100))), CLOCK);
    expect(twin.execute(makeCommand(K.AddExercise, card, on(A, 101)), CLOCK)).toMatchObject({
      ok: true,
    });
    const undo = inverseOf(
      twin.execute(
        makeCommand(K.RemoveExercise, { workoutExerciseId: testUuid(3000) }, on(A, 102)),
        CLOCK,
      ),
      on(A, 103),
    );
    if (undo?.kind !== COMMAND_KIND.AddExercise) throw new Error('RemoveExercise has an inverse');
    // A pending card with the longest plans: "Start new" deletes W, its undo is a snapshot.
    const plans = worstSets(3200, 19).map((set) => ({
      ...set,
      status: 'pending' as const,
      doneAt: null,
      weightKg: null,
      reps: null,
      inputValue: null,
      rpe: null,
      plannedReps: 2147483647,
      plannedSeconds: 86399,
    }));
    const pending = addExercisePayload(testUuid(3002), 0, {
      sets: plans,
      note: { noteId: testUuid(3003), text: TEXT.repeat(60).slice(0, NOTE_TEXT_MAX_LENGTH) },
    });
    expect(twin.execute(makeCommand(K.AddExercise, pending, on(A, 104)), CLOCK)).toMatchObject({
      ok: true,
    });
    const start = inverseOf(
      twin.execute(
        makeCommand(
          K.StartWorkout,
          { ...startWorkoutPayload(W2, testIsoAt(201)), replaces: W },
          on(A, 201),
        ),
        CLOCK,
      ),
      on(A, 203),
    );
    if (start?.kind !== COMMAND_KIND.DiscardWorkout || start.payload.replaced?.kind !== 'restore') {
      throw new Error('the undo of "Start new" carries a snapshot');
    }
    for (const envelope of [undo, start, { text: TEXT, list: [], obj: {}, n: [-0.5, 1e20] }]) {
      expect(envelopeBytes(envelope)).toBe(await serverBytes(envelope));
    }
    expect(fitsEnvelope(undo)).toBe(true);
  });

  it.each([
    ['the phone budget', ENVELOPE_BUDGET_BYTES, null],
    ['the cap', MAX_ENVELOPE_BYTES, null],
    ['one byte over the cap', MAX_ENVELOPE_BYTES + 1, 'invalid_payload'],
  ])('a card command of %s: %s', async (_, size, refusal) => {
    const command = sizedCard(size);
    expect(envelopeBytes(command)).toBe(size);
    expect(fitsEnvelope(command)).toBe(size <= ENVELOPE_BUDGET_BYTES);
    const { results } = await db.applyCommands(ACCOUNT.userId, [command]);
    expect(results.map(serverRefusal)).toEqual([refusal]);
  });
});

/** AddExercise of exactly `size` bytes: sets to come near, then the note's length. */
const sizedCard = (size: number): Command => {
  const base = 4000 + size;
  const make = (sets: number, note: number) =>
    makeCommand(
      K.AddExercise,
      addExercisePayload(testUuid(base), 0, {
        workoutId: W,
        sets: Array.from({ length: sets }, (_, i) =>
          makeCardSet({ id: testUuid(base * 1000 + i), setNo: i + 1 }),
        ),
        note: { noteId: testUuid(base + 1), text: 'n'.repeat(note) },
      }),
      on(A, 300 + (size % 100)),
    );
  let sets = 0;
  while (envelopeBytes(make(sets + 1, 1)) < size - NOTE_TEXT_MAX_LENGTH / 2) sets += 1;
  const note = size - envelopeBytes(make(sets, 0));
  return make(sets, note);
};
