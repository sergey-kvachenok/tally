// A set done offline on phone B is never lost when phone A closes the workout meanwhile
// (decisions/commands.md): LogSet into a finished workout is accepted whatever the finish kind
// and whichever device holds it, and moves finishedAt to a later doneAt. Each scenario runs in
// both delivery orders; the server ends where the shared appliers end.
import { type Command, lostSetOf } from '@tally/shared/commands';
import { type MemoryModel, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { CLOCK, accountTwin, addAccount, serverRefusal } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  startWorkoutPayload,
} from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';
import { A, ACCOUNT, B, BASE, C, K, S1, S2, W, W2, on, replay } from './start-new-scenario';

const S4 = testUuid(144);
const startNew = makeCommand(
  K.StartWorkout,
  { ...startWorkoutPayload(W2, testIsoAt(201)), replaces: W },
  on(A, 201),
);
/** LogSet on card C as phone B sends it, with the restore of B's model at that moment. */
const logOnB = (b: MemoryModel, setId: string, n: number): Command => {
  const restore = lostSetOf(b, setId);
  if (restore === null) throw new Error('phone B has the set');
  return makeCommand(
    K.LogSet,
    { ...logSetPayload(setId, testIsoAt(n)), workoutExerciseId: C, restore },
    on(B, n),
  );
};
/** Records B's commands on B's model as B applies them offline. */
const onB = (b: MemoryModel, build: ((b: MemoryModel) => Command)[]): Command[] =>
  build.map((make) => {
    const command = make(b);
    expect(b.execute(command, CLOCK).ok).toBe(true);
    return command;
  });

type Scenario = {
  readonly online: Command[];
  readonly phoneA: Command[];
  readonly phoneB: ((b: MemoryModel) => Command)[];
  readonly expect: (twin: MemoryModel) => void;
};

const SCENARIOS: [string, Scenario][] = [
  [
    '(a) S1 on the server, B logs S2, A starts new',
    {
      online: [makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(150)), on(A, 150))],
      phoneA: [startNew],
      phoneB: [(b) => logOnB(b, S2, 210)],
      expect: (twin) => {
        expect(twin.getWorkout(W)).toMatchObject({
          finishedAt: testIsoAt(210),
          finishKind: 'auto',
        });
        expect([S1, S2].map((id) => twin.getSet(id)?.status)).toEqual(['done', 'done']);
        expect(twin.getActiveWorkout(ACCOUNT.userId)?.id).toBe(W2);
      },
    },
  ],
  [
    '(b) B brings the workout back, then "+ set" and "✓"',
    {
      online: [],
      phoneA: [makeCommand(K.StartWorkout, startNew.payload, on(A, 200))],
      phoneB: [
        (b) => logOnB(b, S1, 210),
        () => makeCommand(K.AddSet, addSetPayload(S4, 3), on(B, 211)),
        (b) => logOnB(b, S4, 212),
      ],
      expect: (twin) => {
        expect(twin.getWorkout(W)).toMatchObject({
          finishedAt: testIsoAt(212),
          finishKind: 'auto',
        });
        expect([S1, S4].map((id) => twin.getSet(id)?.status)).toEqual(['done', 'done']);
        expect(twin.getActiveWorkout(ACCOUNT.userId)?.id).toBe(W2);
      },
    },
  ],
  [
    '(c) A holds the workout, deletes S2 and starts new; B logs S2',
    {
      online: [],
      phoneA: [makeCommand(K.DeleteSet, { setId: S2, workoutExerciseId: C }, on(A, 200)), startNew],
      phoneB: [(b) => logOnB(b, S2, 210)],
      expect: (twin) => {
        expect(twin.getWorkout(W)).toMatchObject({
          finishedAt: testIsoAt(210),
          finishKind: 'auto',
        });
        expect(twin.getSet(S2)?.status).toBe('done');
        expect(twin.getActiveWorkout(ACCOUNT.userId)?.id).toBe(W2);
      },
    },
  ],
  [
    '(d) A finishes the workout by hand; B logs S1',
    {
      online: [],
      phoneA: [makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(200)), on(A, 200))],
      phoneB: [(b) => logOnB(b, S1, 210)],
      expect: (twin) => {
        expect(twin.getWorkout(W)?.finishKind).toBe('manual');
        expect(twin.getSet(S1)?.status).toBe('done');
        expect(twin.getActiveWorkout(ACCOUNT.userId)).toBeNull();
      },
    },
  ],
];

describe.each(SCENARIOS)('%s', (_, scenario) => {
  it.each([
    ['phone A first', true],
    ['phone B first', false],
  ])('%s: no set of B is lost, the server matches shared', async (__, aFirst) => {
    const db = await SchemaDb.create();
    try {
      await addAccount(db, ACCOUNT);
      const [b, twin] = [accountTwin(ACCOUNT), accountTwin(ACCOUNT)];
      const base = [...BASE, ...scenario.online];
      for (const model of [b, twin])
        expect(replay(model, base).every((r) => r === null)).toBe(true);
      await db.applyCommands(ACCOUNT.userId, base);
      const fromB = onB(b, scenario.phoneB);
      for (const batch of aFirst ? [scenario.phoneA, fromB] : [fromB, scenario.phoneA]) {
        const { results } = await db.applyCommands(ACCOUNT.userId, batch);
        expect(results.map(serverRefusal)).toEqual(replay(twin, batch));
        if (batch === fromB) expect(results.every((r) => serverRefusal(r) === null)).toBe(true);
      }
      expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(twin.domainState());
      scenario.expect(twin);
    } finally {
      await db.close();
    }
  });
});
