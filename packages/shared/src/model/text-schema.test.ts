import { describe, expect, it } from 'vitest';

import { COMMAND_KIND } from '../commands/vocabulary';
import { parseCommand } from '../commands/command';
import { makeCommand, TEST_ID } from '../testing';
import { isStorableText, textSchema } from './row-fields';

// Text Postgres refuses (NUL, a lone surrogate) is refused by validation, never cleaned.

describe('storable text', () => {
  it.each([
    ['plain and emoji', 'Жим 💪', true],
    ['NUL', 'a\u0000b', false],
    ['a lone high surrogate', 'a\uD83Db', false],
    ['a lone low surrogate at the end', 'a\uDCAA', false],
    ['a high surrogate at the end', 'a\uD83D', false],
  ])('%s', (_, text, ok) => {
    expect(isStorableText(text)).toBe(ok);
    expect(textSchema.safeParse(text).success).toBe(ok);
  });

  it('a note with NUL never becomes a command', () => {
    const note = { noteId: TEST_ID.Note, workoutId: TEST_ID.Workout, workoutExerciseId: null };
    expect(parseCommand(makeCommand(COMMAND_KIND.AddNote, { ...note, text: 'ok' })).ok).toBe(true);
    expect(parseCommand(makeCommand(COMMAND_KIND.AddNote, { ...note, text: 'x\u0000' })).ok).toBe(
      false,
    );
  });
});
