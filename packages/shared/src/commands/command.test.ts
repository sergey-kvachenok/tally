import { describe, expect, it } from 'vitest';

import { makeCommand, TEST_ENVELOPE, TEST_ID, testIsoAt } from '../testing';
import { parseCommand, withEnvelope } from './command';
import { IMPLEMENTED_KINDS, isImplementedKind } from './payloads';
import { COMMAND_KIND, COMMAND_KINDS } from './vocabulary';

const logSet = makeCommand(COMMAND_KIND.LogSet, {
  setId: TEST_ID.Set,
  workoutExerciseId: TEST_ID.Card,
  weightKg: 100,
  reps: 10,
  seconds: null,
  distanceM: null,
  rpe: 8.5,
  inputUnit: 'kg',
  inputValue: 100,
  plannedRestSec: 120,
  actualRestSec: 130,
  doneAt: testIsoAt(60),
});

const withPayload = (payload: object) => ({
  ...logSet,
  payload: { ...logSet.payload, ...payload },
});

describe('parseCommand', () => {
  it('parses a well-formed LogSet', () => {
    const parsed = parseCommand(JSON.parse(JSON.stringify(logSet)));
    expect(parsed).toEqual({ ok: true, command: logSet });
  });

  it('refuses an unknown payload key', () => {
    const parsed = parseCommand(withPayload({ mood: 'great' }));
    expect(parsed.ok).toBe(false);
  });

  it('refuses an unknown envelope key', () => {
    expect(parseCommand({ ...logSet, userId: TEST_ID.User }).ok).toBe(false);
  });

  it('refuses rpe 10.3 and rpe off the half step', () => {
    expect(parseCommand(withPayload({ rpe: 10.3 })).ok).toBe(false);
    expect(parseCommand(withPayload({ rpe: 7.3 })).ok).toBe(false);
    expect(parseCommand(withPayload({ rpe: 10 })).ok).toBe(true);
  });

  it('refuses negative reps and fractional reps', () => {
    expect(parseCommand(withPayload({ reps: -1 })).ok).toBe(false);
    expect(parseCommand(withPayload({ reps: 2.5 })).ok).toBe(false);
  });

  it('refuses an input unit outside kg / lb', () => {
    expect(parseCommand(withPayload({ inputUnit: 'stone' })).ok).toBe(false);
  });

  it('refuses a payload of another kind', () => {
    expect(parseCommand({ ...logSet, kind: COMMAND_KIND.StartWorkout }).ok).toBe(false);
  });

  it('reports the path of every issue and never throws', () => {
    const parsed = parseCommand(withPayload({ reps: -1 }));
    expect(parsed.ok ? [] : parsed.issues.map((i) => i.path)).toContain('payload.reps');
    expect(parseCommand(null).ok).toBe(false);
    expect(parseCommand('LogSet').ok).toBe(false);
  });

  it('refuses a kind the vocabulary has but no slice implemented', () => {
    expect(parseCommand({ ...logSet, kind: COMMAND_KIND.PauseWorkout }).ok).toBe(false);
  });

  it('refuses an empty EditSet and an EditSet field set to undefined', () => {
    const ref = { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card };
    const edit = (payload: object) => ({ ...TEST_ENVELOPE, kind: COMMAND_KIND.EditSet, payload });
    expect(parseCommand(edit(ref)).ok).toBe(false);
    expect(parseCommand(edit({ ...ref, reps: undefined })).ok).toBe(false);
    expect(parseCommand(edit({ ...ref, reps: 8 })).ok).toBe(true);
  });

  it('refuses an empty UpdateSettings and a setting outside its enum', () => {
    const update = (payload: object) => ({
      ...TEST_ENVELOPE,
      kind: COMMAND_KIND.UpdateSettings,
      payload,
    });
    expect(parseCommand(update({})).ok).toBe(false);
    expect(parseCommand(update({ theme: 'neon' })).ok).toBe(false);
    expect(parseCommand(update({ theme: 'night' })).ok).toBe(true);
  });

  it('parses StartSet with a time and with null', () => {
    const start = (startedAt: string | null) => ({
      ...TEST_ENVELOPE,
      kind: COMMAND_KIND.StartSet,
      payload: { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card, startedAt },
    });
    expect(parseCommand(start(testIsoAt(10))).ok).toBe(true);
    expect(parseCommand(start(null)).ok).toBe(true);
    expect(parseCommand(start('yesterday')).ok).toBe(false);
  });
});

describe('implemented kinds', () => {
  it('are all vocabulary kinds, StartSet among them', () => {
    for (const kind of IMPLEMENTED_KINDS) expect(COMMAND_KINDS).toContain(kind);
    expect(IMPLEMENTED_KINDS).toContain(COMMAND_KIND.StartSet);
    expect(IMPLEMENTED_KINDS).toHaveLength(31);
  });

  it('narrows by isImplementedKind', () => {
    expect(isImplementedKind(COMMAND_KIND.LogSet)).toBe(true);
    expect(isImplementedKind(COMMAND_KIND.PauseWorkout)).toBe(false);
    expect(isImplementedKind('toString')).toBe(false);
  });

  it('withEnvelope completes an inverse into a parseable command', () => {
    const inverse = { kind: COMMAND_KIND.DiscardWorkout, payload: { workoutId: TEST_ID.Workout } };
    expect(parseCommand(withEnvelope(inverse, TEST_ENVELOPE)).ok).toBe(true);
  });
});
