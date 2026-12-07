import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import {
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from '../db/sqlite-read-model';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { EMPTY_PROJECTION, type WorkoutProjection } from './app-state';
import { applyTouched } from './apply-touched';
import { projectModel } from './project-model';

const T = TABLE_NAME;
const [CARD_B, SET_B, OLD_W, OLD_CARD, MERGED] = [41, 42, 43, 44, 45].map(testUuid) as [
  string,
  string,
  string,
  string,
  string,
];
const NOW = testIsoAt(0);

const seeded = () => {
  const db = openMigratedNodeDb();
  writeRowChanges(
    db,
    seedChanges({
      user_exercises: [makeUserExercise({ name: 'Squat' })],
      workouts: [
        makeWorkout(),
        makeWorkout({
          id: OLD_W,
          startedAt: testIsoAt(-9000),
          finishedAt: testIsoAt(-8000),
          finishKind: 'manual',
        }),
      ],
      workout_exercises: [makeWorkoutExercise()],
      sets: [makeSet(), makeSet({ id: testUuid(9), setNo: 2 })],
    }),
  );
  const model = createSqliteReadModel(db, TEST_ID.User);
  return { db, model, state: projectModel(model, EMPTY_PROJECTION) };
};

const del = (table: (typeof T)[keyof typeof T], id: string): RowChange => ({
  table,
  op: ROW_CHANGE_OP.Delete,
  id,
  clientTs: NOW,
});

const applied = (s: ReturnType<typeof seeded>, rows: { table: string; id: string }[]) => {
  const next = applyTouched(s.model, s.state, rows as never);
  if (next === 'reproject') throw new Error('expected a point update');
  return next;
};

const full = (s: ReturnType<typeof seeded>): WorkoutProjection =>
  projectModel(s.model, EMPTY_PROJECTION);

describe('point update of touched rows', () => {
  it('applies cards before sets whatever the order of the rows', () => {
    const s = seeded();
    writeRowChanges(
      s.db,
      seedChanges({
        workout_exercises: [makeWorkoutExercise({ id: CARD_B, position: 1 })],
        sets: [makeSet({ id: SET_B, workoutExerciseId: CARD_B })],
      }),
    );
    const next = applied(s, [
      { table: T.Sets, id: SET_B },
      { table: T.WorkoutExercises, id: CARD_B },
    ]);
    expect(next.setIdsByCard[CARD_B]).toEqual([SET_B]);
    expect(next).toEqual(full(s));
  });

  it('a removed card leaves no empty key and takes its sets', () => {
    const s = seeded();
    writeRowChanges(s.db, [
      del(T.WorkoutExercises, TEST_ID.Card),
      del(T.Sets, TEST_ID.Set),
      del(T.Sets, testUuid(9)),
    ]);
    const next = applied(s, [{ table: T.WorkoutExercises, id: TEST_ID.Card }]);
    expect(next.setIdsByCard).toEqual({});
    expect(next.setsById).toEqual({});
    expect(next).toEqual(full(s));
  });

  it('a card that left the workout takes its sets out of the store (history re-read)', () => {
    const s = seeded();
    writeRowChanges(
      s.db,
      seedChanges({ workout_exercises: [makeWorkoutExercise({ workoutId: OLD_W })] }),
    );
    const next = applied(s, [{ table: T.WorkoutExercises, id: TEST_ID.Card }]);
    expect(next.setsById).toEqual({});
    expect(next.cardIds).toEqual([]);
    expect(next).toEqual(full(s));
  });

  it('a merge brings the merged exercise\'s history into "last time"', () => {
    const s = seeded();
    writeRowChanges(
      s.db,
      seedChanges({
        user_exercises: [
          makeUserExercise({ id: MERGED, name: 'Old squat', mergedInto: TEST_ID.Exercise }),
        ],
        workout_exercises: [
          makeWorkoutExercise({ id: OLD_CARD, workoutId: OLD_W, exerciseId: MERGED }),
        ],
        sets: [
          makeSet({
            id: testUuid(46),
            workoutExerciseId: OLD_CARD,
            status: 'done',
            weightKg: 80,
            reps: 5,
          }),
        ],
      }),
    );
    const next = applied(s, [{ table: T.UserExercises, id: MERGED }]);
    const info = next.exerciseInfo[TEST_ID.Exercise];
    expect(info?.aliases).toEqual([TEST_ID.Exercise, MERGED].sort());
    expect(info?.previousSets.map((set) => set.weightKg)).toEqual([80]);
    expect(next).toEqual(full(s));
  });
});
