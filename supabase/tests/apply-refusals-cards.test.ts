// Refusal parity of the S3 card commands: SQL refuses exactly where the shared appliers
// refuse, with the same code, for the owner and for another account; nothing changes.
import { COMMAND_KIND } from '@tally/shared/commands';
import {
  TEST_ID,
  addExercisePayload,
  makeCardSet,
  makeCommand,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, it } from 'vitest';

import { at } from './command-pair';
import {
  BASE_ID,
  BASE_NOTE_ID as NOTE,
  type Case,
  type RefusalBase,
  createRefusalBaseWithNote,
  describeParity,
  expectBaseUnchanged,
} from './refusal-base';

const K = COMMAND_KIND;
const c = makeCommand;
const { Workout: W, Card: C, FinishedCard: CF, Unknown: UNKNOWN } = BASE_ID;
const { PendingSet: P } = BASE_ID;

let base: RefusalBase;
beforeAll(async () => {
  base = await createRefusalBaseWithNote();
});
afterAll(() => base.db.close());

const add = (overrides: Parameters<typeof addExercisePayload>[2]) =>
  addExercisePayload(UNKNOWN, 1, overrides);
const order = (ids: string[]) => ({ workoutId: W, order: ids, source: 'manual' }) as const;

const CARDS: Case[] = [
  [
    'AddExercise to an unknown workout',
    (n) => c(K.AddExercise, add({ workoutId: testUuid(98) }), at(n)),
    'workout_not_found',
  ],
  [
    'AddExercise with a taken card id',
    (n) => c(K.AddExercise, { ...add({}), workoutExerciseId: C }, at(n)),
    'workout_exercise_exists',
  ],
  [
    'AddExercise of an unknown exercise',
    (n) => c(K.AddExercise, add({ exerciseId: testUuid(97) }), at(n)),
    'exercise_not_found',
  ],
  [
    'AddExercise into a group',
    (n) => c(K.AddExercise, add({ supersetGroupId: testUuid(96) }), at(n)),
    'superset_group_not_found',
  ],
  [
    'AddExercise past the end',
    (n) => c(K.AddExercise, add({ position: 5 }), at(n)),
    'position_out_of_range',
  ],
  [
    'AddExercise with a taken set id',
    (n) => c(K.AddExercise, add({ sets: [makeCardSet({ id: P })] }), at(n)),
    'set_exists',
  ],
  [
    'RemoveExercise of an unknown card',
    (n) => c(K.RemoveExercise, { workoutExerciseId: UNKNOWN }, at(n)),
    'workout_exercise_not_found',
  ],
  [
    'ReplaceExercise of a card with done sets',
    (n) =>
      c(
        K.ReplaceExercise,
        { workoutExerciseId: C, newExerciseId: TEST_ID.Exercise, sets: [] },
        at(n),
      ),
    'workout_exercise_has_done_sets',
  ],
  [
    'ReplaceExercise with an unknown exercise',
    (n) =>
      c(K.ReplaceExercise, { workoutExerciseId: CF, newExerciseId: testUuid(97), sets: [] }, at(n)),
    'exercise_not_found',
  ],
  [
    'UnskipExercise of a pending card',
    (n) => c(K.UnskipExercise, { workoutExerciseId: C }, at(n)),
    'workout_exercise_not_skipped',
  ],
  [
    'ReorderExercise missing a card',
    (n) => c(K.ReorderExercise, order([UNKNOWN]), at(n)),
    'order_mismatch',
  ],
  [
    'ReorderExercise of an unknown workout',
    (n) => c(K.ReorderExercise, { ...order([C]), workoutId: testUuid(98) }, at(n)),
    'workout_not_found',
  ],
];

const STRANGER: Case[] = [
  [
    'AddExercise into a stranger workout',
    (n) => c(K.AddExercise, { ...add({}), exerciseId: testUuid(31) }, at(n)),
    'workout_not_found',
  ],
  [
    'EditNote of a stranger note',
    (n) => c(K.EditNote, { noteId: NOTE, text: 'mine' }, at(n)),
    'note_not_found',
  ],
  [
    'SkipExercise of a stranger card',
    (n) =>
      c(K.SkipExercise, { workoutExerciseId: C, reason: null, skippedAt: testIsoAt(n) }, at(n)),
    'workout_exercise_not_found',
  ],
];

describeParity('refusal parity: cards', CARDS, 700, () => base);
describeParity('refusal parity: another account', STRANGER, 900, () => base, true);

describe('refusal parity: nothing changed', () => {
  it('both sides still hold the base state after every refusal', async () => {
    await expectBaseUnchanged(base);
  });
});
