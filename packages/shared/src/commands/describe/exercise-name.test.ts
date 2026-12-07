import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import {
  createMemoryModel,
  makeCommand,
  makeUserExercise,
  makeWorkoutExercise,
  TEST_ID,
  testUuid,
} from '../../testing';
import { COMMAND_KIND } from '../vocabulary';
import { describeCommand } from './describe-command';
import { exerciseNameOf } from './exercise-name';

const CATALOG = testUuid(900);
const SQUAT = testUuid(901);
const CURL = testUuid(902);
const FIRST = testUuid(911);
const LIFTED = testUuid(912);

const model = createMemoryModel(
  {
    user_exercises: [
      makeUserExercise({ id: SQUAT, catalogId: CATALOG, name: null }),
      makeUserExercise({ id: CURL, name: 'Мой сгиб' }),
    ],
    workout_exercises: [
      makeWorkoutExercise({ id: FIRST, exerciseId: CURL, position: 0 }),
      makeWorkoutExercise({ id: LIFTED, exerciseId: SQUAT, position: 1 }),
    ],
  },
  TEST_ID.User,
  [CATALOG],
  { [CATALOG]: { ru: 'Присед', en: 'Squat', pl: 'Przysiad' } },
);

const reorder = (order: readonly string[]) =>
  makeCommand(COMMAND_KIND.ReorderExercise, {
    workoutId: TEST_ID.Workout,
    order: [...order],
    source: 'auto',
  });

describe('exercise names in toasts', () => {
  it('names a catalog exercise per locale and an own exercise as typed', () => {
    const squat = exerciseNameOf(model, SQUAT);
    expect(
      squat &&
        formatMessage('pl', { key: 'toast.reorderExerciseAutoNamed', params: { exercise: squat } }),
    ).toBe('Ćwiczenie „Przysiad” przeniesione wyżej');
    expect(exerciseNameOf(model, CURL)).toEqual({ names: {}, fallback: 'Мой сгиб' });
    expect(exerciseNameOf(model, testUuid(999))).toBeNull();
  });

  it('the automatic reorder names the card it lifts', () => {
    const description = describeCommand(reorder([LIFTED, FIRST]), model);
    expect(description.ok && formatMessage('en', description.message)).toBe('Squat moved up');
    expect(description.ok && formatMessage('ru', description.message)).toBe(
      'Упражнение «Присед» перенесено выше',
    );
  });

  it('falls back to the plain text when no card moves up', () => {
    const description = describeCommand(reorder([FIRST, LIFTED]), model);
    expect(description.ok && formatMessage('en', description.message)).toBe('Exercise moved up');
  });
});
