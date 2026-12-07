import {
  COMMAND_KIND,
  COMMAND_SOURCE,
  type Command,
  lostSetOf,
  REFUSAL_REASON,
} from '@tally/shared/commands';
import { COMMAND_RESULT, TABLE_NAME } from '@tally/shared/model';
import {
  addExercisePayload,
  createMemoryModel,
  fixedClock,
  makeCardSet,
  makeCommand,
  makeSettings,
  makeUserExercise,
  projectDomainState,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { fromSqlRow } from '../db/row-mapper';
import { MIRRORED_TABLES } from '../db/table-schemas';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { startWorkoutInput } from '../store/testing/harness';
import { asServerRow, createEngineHarness } from './testing/engine-harness';

// This phone (A) taps "Start new" without done sets while phone B, offline, logged a set in the
// old workout (decisions/commands.md). B's LogSet reaches A through Realtime, A's commands reach
// the server after or before it: A ends with the server's rows and one active workout; when A
// came first the old workout is in A's history, finished automatically, and never active.

const K = COMMAND_KIND;
const W = TEST_ID.Workout;
const S1 = testUuid(141);
const model = () =>
  createMemoryModel({ user_settings: [makeSettings()], user_exercises: [makeUserExercise()] });
const BASE: Command[] = [
  makeCommand(K.StartWorkout, {
    workoutId: W,
    templateId: null,
    templateVersionId: null,
    programRoundItemId: null,
    startedAt: testIsoAt(-600),
    defaultRestSec: 90,
    displayUnit: 'kg',
  }),
  makeCommand(
    K.AddExercise,
    addExercisePayload(TEST_ID.Card, 0, { sets: [makeCardSet({ id: S1 })] }),
    {
      commandId: testUuid(701),
    },
  ),
];

/** Phone B's LogSet of S1 with its restore, done at 60 s. */
const logOnB = (): Command => {
  const b = model();
  for (const command of BASE) b.execute(command, fixedClock());
  const restore = lostSetOf(b, S1);
  if (restore === null) throw new Error('phone B has the set');
  return makeCommand(
    K.LogSet,
    {
      setId: S1,
      workoutExerciseId: TEST_ID.Card,
      weightKg: 100,
      reps: 5,
      seconds: null,
      distanceM: null,
      rpe: null,
      inputUnit: 'kg',
      inputValue: 100,
      plannedRestSec: null,
      actualRestSec: null,
      doneAt: testIsoAt(60),
      restore,
    },
    { deviceId: TEST_ID.OtherDevice, commandId: testUuid(702), clientTs: testIsoAt(60) },
  );
};

describe.each([
  ['this phone first', true],
  ['phone B first', false],
] as const)('a set logged in a workout this phone discarded, %s', (_, aFirst) => {
  it('this phone ends with the server rows and exactly one active workout', async () => {
    const { h, server, goOnline } = createEngineHarness();
    const twin = model();
    for (const command of BASE) twin.execute(command, fixedClock());
    writeRowChanges(
      h.db,
      seedChanges(Object.fromEntries(MIRRORED_TABLES.map((t) => [t, twin.rows(t)]))),
    );
    const discard = h.dispatch({
      kind: K.DiscardWorkout,
      source: COMMAND_SOURCE.Ui,
      payload: { workoutId: W },
    });
    const start = h.dispatch(startWorkoutInput());
    if (!discard.ok || !start.ok) throw new Error('this phone applies "Start new"');
    const mine = [discard.command, start.command];
    const W2 = start.command.kind === K.StartWorkout ? start.command.payload.workoutId : '';
    const fromB = logOnB();
    server.listener?.({
      command_id: fromB.commandId,
      device_id: TEST_ID.OtherDevice,
      result: COMMAND_RESULT.Applied,
      payload: fromB,
      applied_at: testIsoAt(61),
    });
    // B's LogSet applies here at once: the old workout is back in history, W2 stays active.
    expect(h.db.all('select finish_kind from workouts where id = ?', [W])).toEqual([
      { finish_kind: 'auto' },
    ]);
    expect(h.store.getState().workout?.id).toBe(W2);
    const refusals = (aFirst ? [...mine, fromB] : [fromB, ...mine]).map((command) => {
      const result = twin.execute(command, fixedClock());
      return [command.commandId, result.ok ? null : result.refusal] as const;
    });
    const refused = new Map(refusals.filter(([, r]) => r !== null));
    expect([...refused.values()]).toEqual(
      aFirst ? [] : [REFUSAL_REASON.WorkoutHasDoneSets, REFUSAL_REASON.ActiveWorkoutExists],
    );
    server.answer = (command) => {
      const reason = refused.get(command.commandId);
      return reason === undefined
        ? { commandId: command.commandId, result: COMMAND_RESULT.Applied }
        : { commandId: command.commandId, result: COMMAND_RESULT.Refused, refusalReason: reason };
    };
    for (const table of MIRRORED_TABLES) server.rows[table] = twin.rows(table).map(asServerRow);
    await goOnline();
    const phone = Object.fromEntries(
      MIRRORED_TABLES.map((t) => [t, h.db.all(`select * from ${t}`).map((r) => fromSqlRow(t, r))]),
    );
    expect(projectDomainState(phone)).toEqual(
      projectDomainState(Object.fromEntries(MIRRORED_TABLES.map((t) => [t, twin.rows(t)]))),
    );
    const active = h.db.all(
      'select id from workouts where finished_at is null and deleted_at is null',
    );
    expect(active).toEqual([{ id: aFirst ? W2 : W }]);
    expect(h.store.getState().workout?.id).toBe(aFirst ? W2 : W);
    const old = twin.rows(TABLE_NAME.Workouts).find((row) => row.id === W);
    if (aFirst) expect(old).toMatchObject({ finishedAt: testIsoAt(60), finishKind: 'auto' });
    expect(twin.getSet(S1)?.status).toBe('done');
  });
});
