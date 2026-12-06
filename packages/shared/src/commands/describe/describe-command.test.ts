import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import type { Locale } from '../../model/constants';
import {
  createMemoryModel,
  makeCommand,
  makeSet,
  TEST_ENVELOPE,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { Command } from '../command';
import type { CommandEnvelope } from '../envelope';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { describeCommand } from './describe-command';

const model = createMemoryModel({ sets: [makeSet({ setNo: 3 })] });
const ref = { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card };
const logValues = {
  weightKg: 100,
  reps: 10,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: 'kg',
  inputValue: 100,
  plannedRestSec: null,
  actualRestSec: null,
} as const;
const logSet = makeCommand(COMMAND_KIND.LogSet, { ...ref, ...logValues, doneAt: testIsoAt(60) });

const text = (command: Command | CommandEnvelope, locale: Locale): string => {
  const description = describeCommand(command, model);
  return description.ok ? formatMessage(locale, description.message) : description.refusal;
};

describe('describeCommand', () => {
  it('names the set, its weight and reps in three languages', () => {
    expect(text(logSet, 'ru')).toBe('Подход 3 записан: 100 кг × 10');
    expect(text(logSet, 'en')).toBe('Set 3 logged: 100 kg × 10');
    expect(text(logSet, 'pl')).toBe('Seria 3 zapisana: 100 kg × 10');
  });

  it('shows the weight in the unit the user typed, with a locale decimal mark', () => {
    const lb = makeCommand(COMMAND_KIND.LogSet, {
      ...logSet.payload,
      inputUnit: 'lb',
      inputValue: 225.5,
      weightKg: 102.28,
    });
    expect(text(lb, 'en')).toBe('Set 3 logged: 225.5 lb × 10');
    expect(text(lb, 'ru')).toBe('Подход 3 записан: 225,5 lb × 10');
  });

  it('shortens the toast of a set without weight', () => {
    const bodyweight = makeCommand(COMMAND_KIND.LogSet, {
      ...logSet.payload,
      weightKg: null,
      inputValue: null,
    });
    expect(text(bodyweight, 'en')).toBe('Set 3 logged');
  });

  it('tells a start from a cleared start', () => {
    const start = makeCommand(COMMAND_KIND.StartSet, { ...ref, startedAt: testIsoAt(1) });
    const clear = makeCommand(COMMAND_KIND.StartSet, { ...ref, startedAt: null });
    expect(text(start, 'ru')).toBe('Подход 3 начат');
    expect(text(clear, 'en')).toBe('Start of set 3 cleared');
  });

  it('tells a claim here from the undo that moves the workout away', () => {
    const here = makeCommand(COMMAND_KIND.ClaimWorkout, {
      workoutId: TEST_ID.Workout,
      activeDeviceId: TEST_ID.Device,
    });
    const away = makeCommand(COMMAND_KIND.ClaimWorkout, {
      workoutId: TEST_ID.Workout,
      activeDeviceId: TEST_ID.OtherDevice,
    });
    expect(text(here, 'en')).toBe('Workout continues on this phone');
    expect(text(away, 'en')).toBe('Workout moved back to the other device');
  });

  it('describes AddSet and RestoreSet from the payload, DeleteSet from the model', () => {
    const add = makeCommand(COMMAND_KIND.AddSet, {
      setId: testUuid(101),
      workoutExerciseId: TEST_ID.Card,
      setNo: 4,
      roundNo: null,
      setType: 'work',
      typeSource: 'auto',
      inputUnit: 'kg',
      plannedWeightKg: null,
      plannedReps: null,
      plannedSeconds: null,
      plannedRestSec: null,
    });
    expect(text(add, 'pl')).toBe('Seria 4 dodana');
    expect(text(makeCommand(COMMAND_KIND.DeleteSet, ref), 'ru')).toBe('Подход 3 удалён');
    const restore = makeCommand(COMMAND_KIND.RestoreSet, { set: makeSet({ setNo: 5 }) });
    expect(text(restore, 'en')).toBe('Set 5 restored');
  });

  it('answers set_not_found for a set the model does not have', () => {
    const missing = makeCommand(COMMAND_KIND.DeleteSet, { ...ref, setId: testUuid(999) });
    expect(text(missing, 'en')).toBe(REFUSAL_REASON.SetNotFound);
  });

  it('answers kind_not_implemented for an unimplemented kind, never throws', () => {
    const envelope = { ...TEST_ENVELOPE, kind: COMMAND_KIND.PauseWorkout, payload: {} };
    expect(describeCommand(envelope, model)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.KindNotImplemented,
    });
  });

  it('describes every workout-level kind', () => {
    const workoutId = TEST_ID.Workout;
    const finish = { workoutId, finishedAt: testIsoAt(9), finishKind: 'auto' } as const;
    expect(text(makeCommand(COMMAND_KIND.DiscardWorkout, { workoutId }), 'en')).toBe(
      'Workout discarded',
    );
    expect(text(makeCommand(COMMAND_KIND.FinishWorkout, finish), 'ru')).toBe(
      'Тренировка завершена',
    );
    expect(text(makeCommand(COMMAND_KIND.ReopenWorkout, { workoutId }), 'pl')).toBe(
      'Trening ponownie otwarty',
    );
    expect(text(makeCommand(COMMAND_KIND.UpdateSettings, { soundEnabled: false }), 'en')).toBe(
      'Settings saved',
    );
  });
});
