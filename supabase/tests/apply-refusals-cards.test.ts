// Refusal parity of the S3 card commands: SQL refuses exactly where the shared appliers
// refuse, with the same code, for the owner and for another account; nothing changes.
import { COMMAND_KIND } from '@tally/shared/commands';
import {
  TEST_ID,
  addExercisePayload,
  makeCardSet,
  makeCommand,
  replacementCard,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import {
  BASE_ID,
  BASE_NOTE_ID as NOTE,
  STRANGER_ROWS,
  addStrangerRows,
  type Case,
  type RefusalBase,
  createRefusalBaseWithNote,
  describeParity,
  expectBaseUnchanged,
  runCase,
} from './refusal-base';

const K = COMMAND_KIND;
const c = makeCommand;
const { Workout: W, Card: C, FinishedCard: CF, Unknown: UNKNOWN } = BASE_ID;
const { PendingSet: P } = BASE_ID;

const B_ROWS = STRANGER_ROWS;

let base: RefusalBase;
beforeAll(async () => {
  base = await createRefusalBaseWithNote();
  await addStrangerRows(base);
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
        { workoutExerciseId: C, card: replacementCard(testUuid(29), TEST_ID.Exercise) },
        at(n),
      ),
    'workout_exercise_has_done_sets',
  ],
  [
    'ReplaceExercise with an unknown exercise',
    (n) =>
      c(
        K.ReplaceExercise,
        { workoutExerciseId: CF, card: replacementCard(testUuid(29), testUuid(97)) },
        at(n),
      ),
    'exercise_not_found',
  ],
  [
    'UnskipExercise of a pending card',
    (n) => c(K.UnskipExercise, { workoutExerciseId: C }, at(n)),
    'workout_exercise_not_skipped',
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

const FOREIGN_INSIDE: Case[] = [
  [
    'AddExercise with an exercise of another account',
    (n) => c(K.AddExercise, add({ exerciseId: B_ROWS.Exercise }), at(n)),
    'exercise_not_found',
  ],
  [
    'ReplaceExercise with an exercise of another account',
    (n) =>
      c(
        K.ReplaceExercise,
        { workoutExerciseId: CF, card: replacementCard(testUuid(29), B_ROWS.Exercise) },
        at(n),
      ),
    'exercise_not_found',
  ],
  [
    'AddNote on a card of another account',
    (n) =>
      c(
        K.AddNote,
        { noteId: UNKNOWN, workoutId: W, workoutExerciseId: B_ROWS.Card, text: 'x' },
        at(n),
      ),
    'workout_exercise_not_found',
  ],
  [
    'MarkSetsNotDone with a set of another account',
    (n) => c(K.MarkSetsNotDone, { workoutExerciseId: C, setIds: [B_ROWS.Set] }, at(n)),
    'set_not_found',
  ],
  [
    'DeleteNote of a note of another account',
    (n) => c(K.DeleteNote, { noteId: B_ROWS.Note }, at(n)),
    'note_not_found',
  ],
];

describeParity('refusal parity: cards', CARDS, 700, () => base);
describeParity('refusal parity: resources of another account', FOREIGN_INSIDE, 760, () => base);
describeParity('refusal parity: another account', STRANGER, 900, () => base, true);

const MERGES: [string, (n: number) => ReturnType<typeof c>][] = [
  [
    'AddExercise past the end lands at the end',
    (n) => c(K.AddExercise, { ...add({}), position: 9 }, at(n)),
  ],
  [
    'ReorderExercise ignores a card of another account',
    (n) => c(K.ReorderExercise, order([B_ROWS.Card, C]), at(n)),
  ],
];

describe('merge parity: offline card work applies on both sides', () => {
  it.each(MERGES.map((row, i) => [...row, i] as const))('%s', async (_, make, i) => {
    expect(await runCase(base, base.a, make(790 + i))).toEqual({ memory: null, server: null });
  });
});
describe('refusal parity: nothing changed', () => {
  it('both sides still hold the base state after every refusal', async () => {
    await expectBaseUnchanged(base);
  });
});
