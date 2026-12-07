// The workout's lifecycle clock (decisions/commands.md): a finish, a "Start new" with its undo,
// a reopen and edits or claims from the other phone end alike in every delivery order, on the
// server and the shared twin. Edits and claims never move lifecycleTs, so finish vs edit
// commute, finish vs claim ends finished, edit of finishedAt vs reopen ends running.
import { type Command, lostSetOf } from '@tally/shared/commands';
import { WEIGHT_UNIT } from '@tally/shared/model';
import { inverseOf, makeCommand, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { CLOCK, accountTwin, addAccount, serverRefusal } from './command-pair';
import { finishWorkoutPayload, logSetPayload, startWorkoutPayload } from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';
import { A, ACCOUNT, B, BASE, K, S1, W, W2, on, replay } from './start-new-scenario';

const RUNNING = [...BASE, makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(150)), on(A, 150))];
const FINISHED = [
  ...RUNNING,
  makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(160)), on(A, 160)),
];

const start = makeCommand(
  K.StartWorkout,
  { ...startWorkoutPayload(W2, testIsoAt(201)), replaces: W },
  on(A, 201),
);
const startNew = (base: readonly Command[] = RUNNING): Command[] => {
  const phone = accountTwin(ACCOUNT);
  replay(phone, base);
  const undo = inverseOf(phone.execute(start, CLOCK), on(A, 203));
  if (undo === null) throw new Error('StartWorkout has an inverse');
  return [start, undo];
};
const finish = [makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(210)), on(B, 210))];
const unit = [
  makeCommand(K.EditWorkout, { workoutId: W, displayUnit: WEIGHT_UNIT.Lb }, on(B, 205)),
];
const started = [
  makeCommand(K.EditWorkout, { workoutId: W, startedAt: testIsoAt(90) }, on(B, 206)),
];
const claim = [makeCommand(K.ClaimWorkout, { workoutId: W, activeDeviceId: B }, on(B, 207))];
const editEnd = [
  makeCommand(K.EditWorkout, { workoutId: W, finishedAt: testIsoAt(170) }, on(B, 205)),
];
const reopen = [makeCommand(K.ReopenWorkout, { workoutId: W }, on(A, 206))];
/** Phone B, offline in W without done sets: logs S1 (with its restore), then finishes. */
const logAndFinish = (): Command[] => {
  const b = accountTwin(ACCOUNT);
  replay(b, BASE);
  const restore = lostSetOf(b, S1);
  if (restore === null) throw new Error('phone B has the set');
  return [
    makeCommand(K.LogSet, { ...logSetPayload(S1, testIsoAt(210)), restore }, on(B, 210)),
    makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(212)), on(B, 212)),
  ];
};

/** Every order of two command lists that keeps each list's own order. */
const interleavings = (a: readonly Command[], b: readonly Command[]): Command[][] =>
  a.length === 0 || b.length === 0
    ? [[...a, ...b]]
    : [
        ...interleavings(a.slice(1), b).map((rest) => [a[0]!, ...rest]),
        ...interleavings(a, b.slice(1)).map((rest) => [b[0]!, ...rest]),
      ];

/** What the lifecycle decides: W's times, kind and unit, and which workout is active. */
const outcome = async (base: Command[], order: readonly Command[]) => {
  const db = await SchemaDb.create();
  try {
    await addAccount(db, ACCOUNT);
    const twin = accountTwin(ACCOUNT);
    replay(twin, base);
    await db.applyCommands(ACCOUNT.userId, base);
    for (const command of order) {
      const { results } = await db.applyCommands(ACCOUNT.userId, [command]);
      expect(results.map(serverRefusal)).toEqual(replay(twin, [command]));
    }
    expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
    const w = twin.getWorkout(W);
    // The lifecycle clock is left out of the domain state: compared here on its own.
    const rows = await db.admin<{ lifecycle_ts: Date }>(
      'select lifecycle_ts from public.workouts where id = $1',
      [W],
    );
    expect(rows.map((r) => r.lifecycle_ts.toISOString())).toEqual(
      w === null ? [] : [new Date(w.lifecycleTs).toISOString()],
    );
    return {
      w: w && {
        ...w,
        createdAt: '',
        updatedAt: '',
        clientTs: '',
        lifecycleTs: '',
        activeDeviceId: '',
      },
      w2: twin.getWorkout(W2) !== null,
      active: twin.getActiveWorkout(ACCOUNT.userId)?.id ?? null,
      // What the workout holds: its cards and their sets with status (order aside).
      cards: twin
        .getExercisesOfWorkout(W)
        .map((c) => [c.id, twin.getSetsOfExercise(c.id).map((x) => [x.id, x.status])])
        .sort(),
    };
  } finally {
    await db.close();
  }
};

describe.each([
  ['finish vs edit of the unit', RUNNING, finish, unit, 'finished'],
  ['finish vs edit of the start', RUNNING, finish, started, 'finished'],
  ['finish vs claim', RUNNING, finish, claim, 'finished'],
  ['finish vs "Start new" and undo', RUNNING, finish, startNew(), 'finished'],
  ['edit of the unit vs "Start new" and undo', RUNNING, unit, startNew(), 'running'],
  ['edit of the start vs "Start new" and undo', RUNNING, started, startNew(), 'running'],
  ['claim vs "Start new" and undo', RUNNING, claim, startNew(), 'running'],
  ['edit of the finish vs reopen', FINISHED, editEnd, reopen, 'running'],
  [
    'a set and a finish elsewhere vs "Start new" and undo (restore)',
    BASE,
    logAndFinish(),
    startNew(BASE),
    'finished',
  ],
] as const)('%s', (_, base, a, b, end) => {
  it('every delivery order ends alike', async () => {
    const outcomes = [];
    for (const order of interleavings(a, b)) outcomes.push(await outcome([...base], order));
    for (const other of outcomes.slice(1)) expect(other).toEqual(outcomes[0]);
    expect(outcomes[0]?.w?.finishedAt === null ? 'running' : 'finished').toBe(end);
    expect(outcomes[0]?.w2).toBe(false);
  });
});
