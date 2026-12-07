import { type Command, COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import {
  addExercisePayload,
  makeCardSet,
  makeSet,
  makeUserExercise,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { selectIsOfflineIndicatorOn } from '../store/selectors';
import { asServerRow, createEngineHarness } from './testing/engine-harness';
import type { FakeServer } from './testing/fakes';

// A rule refusal never deletes what the phone logged: the commands wait in the quarantine,
// their rows stay, later commands go on, and only the user's "Retry" or "Discard" ends it.

const S1 = testUuid(141);
const S2 = testUuid(142);

const start = {
  kind: COMMAND_KIND.StartWorkout,
  source: COMMAND_SOURCE.Ui,
  payload: {
    workoutId: TEST_ID.Workout,
    templateId: null,
    templateVersionId: null,
    programRoundItemId: null,
    startedAt: TEST_NOW,
    defaultRestSec: 90,
    displayUnit: 'kg' as const,
  },
};

const addCard = {
  kind: COMMAND_KIND.AddExercise,
  source: COMMAND_SOURCE.Ui,
  payload: addExercisePayload(TEST_ID.Card, 0, {
    sets: [makeCardSet({ id: S1 }), makeCardSet({ id: S2, setNo: 2 })],
  }),
};

const editSet = {
  kind: COMMAND_KIND.EditSet,
  source: COMMAND_SOURCE.Ui,
  payload: { setId: S2, workoutExerciseId: TEST_ID.Card, weightKg: 60 },
};

/** Refuses the commands of `kinds` with workout_not_found, applies the rest. */
const refuseKinds = (server: FakeServer, kinds: readonly string[]) => {
  server.answer = (c: Command) =>
    kinds.includes(c.kind)
      ? {
          commandId: c.commandId,
          result: COMMAND_RESULT.Refused,
          refusalReason: REFUSAL_REASON.WorkoutNotFound,
        }
      : { commandId: c.commandId, result: COMMAND_RESULT.Applied };
};

/** A workout with one card of two sets logged offline. */
const logged = () => {
  const harness = createEngineHarness();
  writeRowChanges(harness.h.db, seedChanges({ user_exercises: [makeUserExercise()] }));
  for (const input of [start, addCard]) expect(harness.h.dispatch(input).ok).toBe(true);
  return harness;
};

const rowCounts = (harness: ReturnType<typeof logged>) =>
  ['workouts', 'workout_exercises', 'sets'].map(
    (table) => harness.h.db.all(`select id from ${table}`).length,
  );

describe('quarantine of rule refusals', () => {
  it('a refused parent keeps the workout, the card, its sets and every outbox entry', async () => {
    const harness = logged();
    refuseKinds(harness.server, [COMMAND_KIND.StartWorkout, COMMAND_KIND.AddExercise]);
    await harness.goOnline();
    expect(rowCounts(harness)).toEqual([1, 1, 2]);
    expect(countOutbox(harness.h.db)).toEqual({ normal: 0, low: 0, quarantined: 2 });
    expect(harness.h.store.getState().workout?.id).toBe(TEST_ID.Workout);
  });

  it('a refused child keeps its row; later commands are still sent', async () => {
    const harness = logged();
    expect(harness.h.dispatch(editSet).ok).toBe(true);
    refuseKinds(harness.server, [COMMAND_KIND.AddExercise]);
    await harness.goOnline();
    expect(harness.server.received.map((c) => c.kind)).toEqual([
      COMMAND_KIND.StartWorkout,
      COMMAND_KIND.AddExercise,
      COMMAND_KIND.EditSet,
    ]);
    expect(rowCounts(harness)).toEqual([1, 1, 2]);
    expect(harness.h.db.all('select weight_kg from sets where id = ?', [S2])).toEqual([
      { weight_kg: 60 },
    ]);
    expect(countOutbox(harness.h.db).quarantined).toBe(1);
  });

  it('quarantined commands are not pending: the offline indicator goes off', async () => {
    const harness = logged();
    refuseKinds(harness.server, [COMMAND_KIND.AddExercise]);
    await harness.goOnline();
    const { sync } = harness.h.store.getState();
    expect(sync).toMatchObject({ pendingNormal: 0, quarantined: 1 });
    expect(selectIsOfflineIndicatorOn(harness.h.store.getState())).toBe(false);
  });

  it('a pull does not overwrite a row a quarantined command holds', async () => {
    const harness = logged();
    harness.h.dispatch(editSet);
    refuseKinds(harness.server, [COMMAND_KIND.EditSet]);
    harness.server.rows.sets = [S1, S2].map((id, n) =>
      asServerRow(makeSet({ id, setNo: n + 1, weightKg: 40 })),
    );
    await harness.goOnline();
    expect(await harness.engine.pull()).toMatchObject({ ok: true });
    // The pull wrote the free row and left the held one as the phone logged it.
    expect(harness.h.db.all('select id, weight_kg from sets order by set_no')).toEqual([
      { id: S1, weight_kg: 40 },
      { id: S2, weight_kg: 60 },
    ]);
  });

  it('a restart shows the quarantined commands again', async () => {
    const harness = logged();
    refuseKinds(harness.server, [COMMAND_KIND.AddExercise]);
    await harness.goOnline();
    harness.engine.stop();
    const again = createEngineHarness(undefined, harness.h.db);
    expect(again.h.store.getState().sync.quarantined).toBe(1);
    expect(rowCounts(again)).toEqual([1, 1, 2]);
  });

  it('"Retry" sends the quarantined commands again, in order', async () => {
    const harness = logged();
    refuseKinds(harness.server, [COMMAND_KIND.StartWorkout, COMMAND_KIND.AddExercise]);
    await harness.goOnline();
    refuseKinds(harness.server, []);
    harness.engine.retryUnsaved();
    expect(harness.h.store.getState().sync).toMatchObject({ quarantined: 0, pendingNormal: 2 });
    await harness.engine.refresh();
    expect(harness.server.received.slice(2).map((c) => c.kind)).toEqual([
      COMMAND_KIND.StartWorkout,
      COMMAND_KIND.AddExercise,
    ]);
    expect(countOutbox(harness.h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
  });
});
