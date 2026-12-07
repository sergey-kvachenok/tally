// Refusals of the undo of "Start new" (decisions/commands.md): forged snapshots are refused on
// both sides; a workout made again names only the caller's template (SQL holds that invariant,
// the shared model has no templates yet); an undo too large for one envelope is refused by the
// server, which is why the phone never offers it, and the largest one the phone offers applies.
import {
  type Command,
  ENVELOPE_BUDGET_BYTES,
  envelopeBytes,
  fitsEnvelope,
} from '@tally/shared/commands';
import { NOTE_TEXT_MAX_LENGTH } from '@tally/shared/model';
import { inverseOf, largeWorkout, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { CLOCK, accountTwin, addAccount, runBoth, serverRefusal } from './command-pair';
import { startWorkoutPayload } from './command-payloads';
import { SchemaDb } from './harness';
import { withPayload } from './refusal-base';
import { A, ACCOUNT, BASE, K, W, W2, on, replay } from './start-new-scenario';

const start = makeCommand(
  K.StartWorkout,
  { ...startWorkoutPayload(W2, testIsoAt(201)), replaces: W },
  on(A, 201),
);

/** A fresh account with W running (`base`), "Start new" applied on both sides, and its undo. */
const startedNew = async (base: Command[]) => {
  const db = await SchemaDb.create();
  await addAccount(db, ACCOUNT);
  const [phone, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
  for (const model of [phone, twin])
    expect(replay(model, base).every((r) => r === null)).toBe(true);
  await db.applyCommands(ACCOUNT.userId, base);
  const undo = inverseOf(phone.execute(start, CLOCK), on(A, 203));
  if (undo?.kind !== K.DiscardWorkout || undo.payload.replaced?.kind !== 'restore') {
    throw new Error('a deleted workout comes back from a snapshot');
  }
  expect(await runBoth(db, twin, start)).toMatchObject({ memory: null });
  return { db, twin, undo, replaced: undo.payload.replaced };
};

/** W with `cards` cards of five sets (and notes of `noteLength`), as phone A built it. */
const bigBase = (cards: number, noteLength = 0): Command[] => [
  BASE[0]!,
  ...largeWorkout(W, { cards, sets: 5, noteLength }).cards.map((card, i) =>
    makeCommand(K.AddExercise, card, on(A, 110 + i)),
  ),
];

describe('the undo of "Start new" refused', () => {
  it('forged snapshots, on both sides', async () => {
    const { db, twin, undo, replaced } = await startedNew(BASE);
    try {
      const [card] = replaced.cards;
      if (card === undefined) throw new Error('W has cards');
      const note = { noteId: testUuid(90), text: 'x' };
      const forged = [
        { workoutId: W2, replaced: { ...replaced, workoutId: W2 } },
        { workoutId: W2, replaced: { ...replaced, cards: [card, card] } },
        { workoutId: W2, replaced: { ...replaced, notes: [note, note] } },
        { workoutId: W2, replaced: { ...replaced, extra: 1 } },
      ];
      for (const [i, payload] of forged.entries()) {
        const { memory, server } = await runBoth(
          db,
          twin,
          withPayload({ ...undo, ...on(A, 204 + i) }, payload),
        );
        expect([memory, serverRefusal(server)]).toEqual(['invalid_payload', 'invalid_payload']);
      }
    } finally {
      await db.close();
    }
  });

  it("another account's template in a workout made again (server)", async () => {
    const { db, undo, replaced } = await startedNew(BASE);
    try {
      const stranger = testUuid(2);
      await db.createUser(stranger);
      await db.admin(
        "insert into public.templates (id, user_id, name, client_ts) values ($1, $2, 'Push', now())",
        [testUuid(95), stranger],
      );
      const workout = { ...replaced.workout, templateId: testUuid(95) };
      const forged = withPayload(undo, { workoutId: W2, replaced: { ...replaced, workout } });
      const { results } = await db.applyCommands(ACCOUNT.userId, [forged]);
      expect(results.map(serverRefusal)).toEqual(['invalid_payload']);
    } finally {
      await db.close();
    }
  });

  it('too large for one envelope (20 × 5 with full notes): the server refuses it', async () => {
    const { db, undo } = await startedNew(bigBase(20, NOTE_TEXT_MAX_LENGTH));
    try {
      expect(fitsEnvelope(undo)).toBe(false);
      const { results } = await db.applyCommands(ACCOUNT.userId, [undo]);
      expect(results.map(serverRefusal)).toEqual(['invalid_payload']);
    } finally {
      await db.close();
    }
  });

  it('the largest undo within the phone budget applies on the server', async () => {
    let cards = 1;
    while (envelopeBytes(undoOf(cards + 1)) <= ENVELOPE_BUDGET_BYTES) cards += 1;
    const { db, twin, undo } = await startedNew(bigBase(cards));
    try {
      expect(fitsEnvelope(undo)).toBe(true);
      expect(await runBoth(db, twin, undo)).toMatchObject({ memory: null });
      expect(twin.getActiveWorkout(ACCOUNT.userId)?.id).toBe(W);
    } finally {
      await db.close();
    }
  });
});

/** The undo of "Start new" for a W of `cards` cards, built on a memory model only. */
const undoOf = (cards: number): Command => {
  const phone = accountTwin(ACCOUNT);
  replay(phone, bigBase(cards));
  const undo = inverseOf(phone.execute(start, CLOCK), on(A, 203));
  if (undo === null) throw new Error('StartWorkout has an inverse');
  return undo;
};
