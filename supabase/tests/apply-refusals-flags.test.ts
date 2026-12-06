// Refusal parity of the S3 set flags, notes, workout edits and library: SQL refuses exactly
// where the shared appliers refuse, with the same code; nothing changes.
import { COMMAND_KIND } from '@tally/shared/commands';
import {
  TEST_ID,
  makeCommand,
  testIsoAt,
  testUuid,
  upsertExercisePayload,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, it } from 'vitest';

import { at } from './command-pair';
import { setRef } from './command-payloads';
import {
  BASE_ID,
  BASE_NOTE_ID as NOTE,
  type Case,
  type RefusalBase,
  createRefusalBaseWithNote,
  describeParity,
  expectBaseUnchanged,
  withPayload,
} from './refusal-base';

const K = COMMAND_KIND;
const c = makeCommand;
const { Workout: W, FinishedWorkout: WF, Card: C, FinishedCard: CF, Unknown: UNKNOWN } = BASE_ID;
const { PendingSet: P, DoneSet: D, FinishedSet: SF } = BASE_ID;

let base: RefusalBase;
beforeAll(async () => {
  base = await createRefusalBaseWithNote();
});
afterAll(() => base.db.close());

const FLAGS: Case[] = [
  [
    'MarkSetsNotDone with a done set',
    (n) => c(K.MarkSetsNotDone, { workoutExerciseId: C, setIds: [P, D] }, at(n)),
    'set_status_mismatch',
  ],
  [
    'MarkSetsPending of a pending set',
    (n) => c(K.MarkSetsPending, { workoutExerciseId: C, setIds: [P] }, at(n)),
    'set_status_mismatch',
  ],
  [
    'MarkSetsNotDone with a set of another card',
    (n) => c(K.MarkSetsNotDone, { workoutExerciseId: C, setIds: [SF] }, at(n)),
    'set_exercise_mismatch',
  ],
  [
    'MarkSetsNotDone on an unknown card',
    (n) => c(K.MarkSetsNotDone, { workoutExerciseId: UNKNOWN, setIds: [P] }, at(n)),
    'workout_exercise_not_found',
  ],
  [
    'SetSetType of an unknown set',
    (n) => c(K.SetSetType, { ...setRef(UNKNOWN), setType: 'warmup', typeSource: 'manual' }, at(n)),
    'set_not_found',
  ],
  [
    'SetRpe on the wrong card',
    (n) => c(K.SetRpe, { ...setRef(P, CF), rpe: 8 }, at(n)),
    'set_exercise_mismatch',
  ],
  [
    'AddNote to an unknown workout',
    (n) =>
      c(
        K.AddNote,
        { noteId: UNKNOWN, workoutId: testUuid(98), workoutExerciseId: null, text: 'x' },
        at(n),
      ),
    'workout_not_found',
  ],
  [
    'AddNote with a taken id',
    (n) => c(K.AddNote, { noteId: NOTE, workoutId: WF, workoutExerciseId: null, text: 'x' }, at(n)),
    'note_exists',
  ],
  [
    'AddNote on a card of another workout',
    (n) => c(K.AddNote, { noteId: UNKNOWN, workoutId: W, workoutExerciseId: CF, text: 'x' }, at(n)),
    'workout_exercise_mismatch',
  ],
  [
    'AddNote to a taken slot',
    (n) =>
      c(K.AddNote, { noteId: UNKNOWN, workoutId: W, workoutExerciseId: null, text: 'x' }, at(n)),
    'note_slot_taken',
  ],
  [
    'EditNote of an unknown note',
    (n) => c(K.EditNote, { noteId: UNKNOWN, text: 'x' }, at(n)),
    'note_not_found',
  ],
  [
    'DeleteNote of an unknown note',
    (n) => c(K.DeleteNote, { noteId: UNKNOWN }, at(n)),
    'note_not_found',
  ],
  [
    'EditWorkout finish of a running workout',
    (n) => c(K.EditWorkout, { workoutId: W, finishedAt: testIsoAt(n) }, at(n)),
    'workout_not_finished',
  ],
  [
    'EditWorkout start after the finish',
    (n) => c(K.EditWorkout, { workoutId: WF, startedAt: testIsoAt(n) }, at(n)),
    'finish_before_start',
  ],
  [
    'UpsertExercise with a changed catalog link',
    (n) =>
      c(
        K.UpsertExercise,
        upsertExercisePayload(TEST_ID.Exercise, { catalogId: testUuid(95) }),
        at(n),
      ),
    'exercise_catalog_changed',
  ],
  [
    'UpsertExercise of an unknown catalog exercise',
    (n) =>
      c(
        K.UpsertExercise,
        upsertExercisePayload(testUuid(93), { catalogId: testUuid(92), name: null }),
        at(n),
      ),
    'catalog_exercise_not_found',
  ],
];

const MALFORMED: Case[] = [
  [
    'MarkSetsNotDone with a repeated set id',
    (n) => c(K.MarkSetsNotDone, { workoutExerciseId: C, setIds: [P, P] }, at(n)),
    'invalid_payload',
  ],
  [
    'ReorderExercise with an empty order',
    (n) =>
      withPayload(c(K.ReorderExercise, { workoutId: W, order: [C], source: 'auto' }, at(n)), {
        workoutId: W,
        order: [],
        source: 'auto',
      }),
    'invalid_payload',
  ],
  [
    'SkipExercise without a time',
    (n) =>
      withPayload(
        c(K.SkipExercise, { workoutExerciseId: C, reason: null, skippedAt: testIsoAt(n) }, at(n)),
        { workoutExerciseId: C, reason: null, skippedAt: null },
      ),
    'invalid_payload',
  ],
  [
    'EditNote without a note id',
    (n) =>
      withPayload(c(K.EditNote, { noteId: NOTE, text: 'x' }, at(n)), { noteId: null, text: 'x' }),
    'invalid_payload',
  ],
  [
    'UpsertExercise with a step finer than the column',
    (n) => c(K.UpsertExercise, upsertExercisePayload(TEST_ID.Exercise, { stepKg: 1.255 }), at(n)),
    'invalid_payload',
  ],
  [
    'UpsertExercise of an own exercise without a name',
    (n) => c(K.UpsertExercise, upsertExercisePayload(testUuid(94), { name: null }), at(n)),
    'invalid_payload',
  ],
];

describeParity('refusal parity: set flags, notes, edits', FLAGS, 800, () => base);
describeParity('refusal parity: malformed S3 payloads', MALFORMED, 850, () => base);

describe('refusal parity: nothing changed', () => {
  it('both sides still hold the base state after every refusal', async () => {
    await expectBaseUnchanged(base);
  });
});
