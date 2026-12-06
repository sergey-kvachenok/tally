import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import type { Locale } from '../../model/constants';
import {
  addExercisePayload,
  createMemoryModel,
  makeCommand,
  makeSet,
  TEST_ID,
  testIsoAt,
  upsertExercisePayload,
} from '../../testing';
import type { Command } from '../command';
import { COMMAND_KIND } from '../vocabulary';
import { describeCommand } from './describe-command';

const K = COMMAND_KIND;
const model = createMemoryModel({ sets: [makeSet({ setNo: 3 })] });
const ref = { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card };
const card = { workoutExerciseId: TEST_ID.Card };

const text = (command: Command, locale: Locale): string => {
  const description = describeCommand(command, model);
  return description.ok ? formatMessage(locale, description.message) : description.refusal;
};

describe('describeCommand: feed, set flags, notes, library, active row', () => {
  it('names the set type and the RPE of a set in three languages', () => {
    const warmup = makeCommand(K.SetSetType, { ...ref, setType: 'warmup', typeSource: 'manual' });
    expect(text(warmup, 'ru')).toBe('Подход 3: разминка');
    expect(text(warmup, 'en')).toBe('Set 3: warm-up');
    expect(text(warmup, 'pl')).toBe('Seria 3: rozgrzewka');
    expect(text(makeCommand(K.SetRpe, { ...ref, rpe: 8.5 }), 'ru')).toBe('RPE подхода 3: 8,5');
    expect(text(makeCommand(K.SetRpe, { ...ref, rpe: null }), 'en')).toBe('Set 3 RPE cleared');
  });

  it('tells a manual reorder from the move on the first tick', () => {
    const order = { workoutId: TEST_ID.Workout, order: [TEST_ID.Card] };
    expect(text(makeCommand(K.ReorderExercise, { ...order, source: 'manual' }), 'en')).toBe(
      'Exercise order changed',
    );
    expect(text(makeCommand(K.ReorderExercise, { ...order, source: 'auto' }), 'ru')).toBe(
      'Упражнение перенесено выше',
    );
  });

  it('describes the card, note, library and draft kinds', () => {
    const skip = { ...card, reason: null, skippedAt: testIsoAt(1) };
    const note = {
      noteId: TEST_ID.Note,
      workoutId: TEST_ID.Workout,
      workoutExerciseId: null,
      text: 'x',
    };
    const cases: [Command, Locale, string][] = [
      [makeCommand(K.AddExercise, addExercisePayload(TEST_ID.Card, 0)), 'en', 'Exercise added'],
      [makeCommand(K.RemoveExercise, card), 'ru', 'Упражнение удалено'],
      [makeCommand(K.SkipExercise, skip), 'pl', 'Pominięto'],
      [makeCommand(K.UnskipExercise, card), 'en', 'Exercise brought back'],
      [makeCommand(K.AddNote, note), 'ru', 'Заметка добавлена'],
      [makeCommand(K.DeleteNote, { noteId: TEST_ID.Note }), 'en', 'Note deleted'],
      [
        makeCommand(K.UpsertExercise, upsertExercisePayload(TEST_ID.Exercise)),
        'pl',
        'Ćwiczenie zapisane',
      ],
      [
        makeCommand(K.EditWorkout, { workoutId: TEST_ID.Workout, displayUnit: 'lb' }),
        'en',
        'Workout updated',
      ],
      [
        makeCommand(K.MarkSetsNotDone, { ...card, setIds: [TEST_ID.Set] }),
        'en',
        'Sets marked as not done',
      ],
      [makeCommand(K.SetDraft, { ...ref, reps: 8 }), 'ru', 'Подход 3 заполнен'],
      [makeCommand(K.ActivateRow, ref), 'en', 'Set 3 is active'],
    ];
    for (const [command, locale, expected] of cases) expect(text(command, locale)).toBe(expected);
  });
});
