import { describe, expect, it } from 'vitest';

import { NOTE_TEXT_MAX_LENGTH } from '../../model/note';
import {
  createMemoryModel,
  fixedClock,
  inverseOf,
  type MemoryModel,
  largeWorkout,
  makeCommand,
  makeNote,
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { Command } from '../command';
import { parseCommand } from '../command';
import { fitsEnvelope } from '../envelope-size';
import { lostSetOf } from './restore-lost-set';
import { COMMAND_KIND } from '../vocabulary';

// "Undo" of "Start new" carries a compact snapshot (decisions/commands.md): reopen for a
// workout the start finished, a restore for one it deleted; snapshot notes only where none is;
// the undoing device holds the workout again; forged snapshots never parse.

const K = COMMAND_KIND;
const clock = fixedClock();
const W = TEST_ID.Workout;
const W2 = testUuid(11);
const B = { deviceId: TEST_ID.OtherDevice };
const LOG = {
  setId: TEST_ID.Set,
  workoutExerciseId: TEST_ID.Card,
  weightKg: 100,
  reps: 5,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: 'kg' as const,
  inputValue: 100,
  plannedRestSec: null,
  actualRestSec: null,
  doneAt: testIsoAt(125),
};

const running = (sets = [makeSet()]) =>
  createMemoryModel({
    workouts: [makeWorkout()],
    user_exercises: [makeUserExercise()],
    workout_exercises: [makeWorkoutExercise()],
    sets,
    notes: [makeNote(), makeNote({ id: testUuid(72), workoutExerciseId: TEST_ID.Card })],
  });
const PLAIN_START = {
  workoutId: W,
  templateId: null,
  templateVersionId: null,
  programRoundItemId: null,
  startedAt: testIsoAt(120),
  defaultRestSec: 90,
  displayUnit: 'kg' as const,
};
const start = makeCommand(K.StartWorkout, { ...PLAIN_START, workoutId: W2, replaces: W });
const undoOf = (model: MemoryModel, envelope = {}): Command => {
  const undo = inverseOf(model.execute(start, clock), { clientTs: testIsoAt(130), ...envelope });
  if (undo === null) throw new Error('StartWorkout has an inverse');
  return undo;
};

describe('the undo of "Start new"', () => {
  it('reopens a workout the start finished, on the undoing device, even after a manual finish', () => {
    const model = running([makeSet({ status: 'done', doneAt: testIsoAt(60) })]);
    const undo = undoOf(model, B);
    expect(undo.payload).toEqual({ workoutId: W2, replaced: { kind: 'reopen', workoutId: W } });
    expect(model.execute(undo, clock).ok).toBe(true);
    expect(model.getWorkout(W)).toMatchObject({
      finishedAt: null,
      finishKind: null,
      activeDeviceId: TEST_ID.OtherDevice,
    });
  });

  it('skips a snapshot note where the card or the workout has one now', () => {
    const [b, model] = [running(), running()];
    const undo = undoOf(model);
    const restore = lostSetOf(b, TEST_ID.Set);
    if (restore === null) throw new Error('phone B has the set');
    const fromB: Command[] = [
      makeCommand(K.LogSet, { ...LOG, restore }, { ...B, clientTs: testIsoAt(125) }),
      makeCommand(
        K.AddNote,
        { noteId: testUuid(91), workoutId: W, workoutExerciseId: null, text: 'B' },
        B,
      ),
      makeCommand(
        K.AddNote,
        { noteId: testUuid(92), workoutId: W, workoutExerciseId: TEST_ID.Card, text: 'B' },
        B,
      ),
    ];
    for (const command of fromB) expect(model.execute(command, clock).ok).toBe(true);
    expect(model.execute(undo, clock).ok).toBe(true);
    const notes = model
      .getNotesOfWorkout(W)
      .map((note) => note.id)
      .sort();
    expect(notes).toEqual([testUuid(91), testUuid(92)]);
    expect(model.getActiveWorkout(TEST_ID.User)?.id).toBe(W);
  });

  it('refuses forged snapshots: itself, repeated ids, two workout notes', () => {
    const undo = undoOf(running());
    if (undo.kind !== K.DiscardWorkout || undo.payload.replaced?.kind !== 'restore') {
      throw new Error('a deleted workout comes back from a snapshot');
    }
    const r = undo.payload.replaced;
    const [card] = r.cards;
    if (card === undefined) throw new Error('the snapshot has the card');
    const note = { noteId: testUuid(90), text: 'x' };
    const forged = [
      { workoutId: W, replaced: { ...r } },
      { workoutId: W2, replaced: { ...r, cards: [card, card] } },
      {
        workoutId: W2,
        replaced: { ...r, cards: [{ ...card, sets: [...card.sets, ...card.sets] }] },
      },
      { workoutId: W2, replaced: { ...r, notes: [note, note] } },
      { workoutId: W2, replaced: { ...r, notes: [{ ...note, noteId: testUuid(72) }] } },
    ];
    for (const payload of forged) expect(parseCommand({ ...undo, payload }).ok).toBe(false);
    expect(parseCommand(undo).ok).toBe(true);
  });

  it('a large deleted workout makes an undo too large for one envelope', () => {
    const model = createMemoryModel({ user_exercises: [makeUserExercise()] });
    model.execute(makeCommand(K.StartWorkout, PLAIN_START), clock);
    const big = largeWorkout(W, { cards: 10, sets: 5, noteLength: NOTE_TEXT_MAX_LENGTH });
    for (const card of big.cards)
      expect(model.execute(makeCommand(K.AddExercise, card), clock).ok).toBe(true);
    const undo = undoOf(model);
    expect(fitsEnvelope(undo)).toBe(false);
    expect(model.getActiveWorkout(TEST_ID.User)?.id).toBe(W2);
  });
});
