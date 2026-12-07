import {
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  testIsoAt,
  TEST_ID,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { lastDoneAt, logSetPayloadOf } from './log-set';

const workout = makeWorkout({ defaultRestSec: 120 });
const card = makeWorkoutExercise();
const set = makeSet({ weightKg: null, reps: null });
const base = { workout, card, set, unit: 'kg' as const, previousDoneAt: testIsoAt(0) };

describe('logSetPayloadOf', () => {
  it('"✓" on an empty row records the placeholder as the fact', () => {
    const payload = logSetPayloadOf(
      { ...base, draft: null, placeholder: { weightKg: 100, reps: 10, seconds: null } },
      testIsoAt(95),
    );
    expect(payload).toMatchObject({
      setId: TEST_ID.Set,
      weightKg: 100,
      reps: 10,
      inputUnit: 'kg',
      inputValue: 100,
      plannedRestSec: 120,
      actualRestSec: 95,
      doneAt: testIsoAt(95),
    });
    expect(payload.restore?.set.id).toBe(TEST_ID.Set);
  });

  it('typed values win over the placeholder and keep the unit typed', () => {
    const draft = {
      ...makeSet(),
      setId: TEST_ID.Set,
      weightKg: 102.06,
      reps: 8,
      inputUnit: 'lb' as const,
      inputValue: 225,
    };
    const payload = logSetPayloadOf(
      {
        ...base,
        previousDoneAt: null,
        draft,
        placeholder: { weightKg: 100, reps: 10, seconds: null },
      },
      testIsoAt(5),
    );
    expect(payload).toMatchObject({ weightKg: 102.06, reps: 8, inputUnit: 'lb', inputValue: 225 });
    expect(payload.actualRestSec).toBeNull();
  });
});

describe('lastDoneAt', () => {
  it('is the latest doneAt of the workout', () => {
    const sets = {
      a: [makeSet({ doneAt: testIsoAt(10) }), makeSet({ doneAt: null })],
      b: [makeSet({ doneAt: testIsoAt(30) })],
    };
    expect(lastDoneAt(sets)).toBe(testIsoAt(30));
    expect(lastDoneAt({})).toBeNull();
  });
});
