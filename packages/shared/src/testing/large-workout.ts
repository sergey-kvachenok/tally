import type { PayloadOf } from '../commands/command';
import type { COMMAND_KIND } from '../commands/vocabulary';
import { addExercisePayload, makeCardSet } from './card-payloads';
import { testUuid } from './ids';

// A large running workout for the envelope-size tests (decisions/commands.md): `cards` cards of
// `sets` pending sets, each card with a note of `noteLength` characters. Ids from 2000 up.

const FIRST_ID = 2000;

export type LargeWorkout = {
  readonly cards: readonly PayloadOf<typeof COMMAND_KIND.AddExercise>[];
};

export const largeWorkout = (
  workoutId: string,
  shape: { readonly cards: number; readonly sets: number; readonly noteLength?: number },
): LargeWorkout => ({
  cards: Array.from({ length: shape.cards }, (_, c) => {
    // Each card takes its own id, its note's and one per set.
    const base = FIRST_ID + c * (shape.sets + 2);
    const sets = Array.from({ length: shape.sets }, (__, s) =>
      makeCardSet({ id: testUuid(base + 2 + s), setNo: s + 1 }),
    );
    const length = shape.noteLength ?? 0;
    const note = length === 0 ? null : { noteId: testUuid(base + 1), text: 'n'.repeat(length) };
    return addExercisePayload(testUuid(base), c, { workoutId, sets, note });
  }),
});
