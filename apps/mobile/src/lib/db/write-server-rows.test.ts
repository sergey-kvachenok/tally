import { COMMAND_KIND, ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME, type WorkoutSet } from '@tally/shared/model';
import { makeCommand, makeSet, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand } from './outbox';
import { readDeferredRows } from './pull-deferred';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';
import { writeServerRows } from './write-server-rows';

const X = testUuid(401);
const Y = testUuid(402);

const upsert = (row: WorkoutSet): RowChange => ({
  table: TABLE_NAME.Sets,
  op: ROW_CHANGE_OP.Upsert,
  id: row.id,
  row,
  clientTs: row.clientTs,
});

/** Set 4 of the card made on this phone (id X) before the server's set 4 (id Y) arrives. */
const withLocalSet4 = () => {
  const db = openMigratedNodeDb();
  writeRowChanges(db, seedChanges({ sets: [makeSet({ id: X, setNo: 4, reps: 5 })] }));
  return db;
};

const serverSet4 = makeSet({ id: Y, setNo: 4, reps: 8, clientTs: testIsoAt(20) });
const setsOf = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select id, set_no, reps from sets order by id');

describe('writeServerRows', () => {
  it("converges a natural-key clash to the server's row", () => {
    const db = withLocalSet4();
    expect(writeServerRows(db, [upsert(serverSet4)])).toEqual([]);
    expect(setsOf(db)).toEqual([{ id: Y, set_no: 4, reps: 8 }]);
  });

  it('keeps a clashing row a pending command wrote and reports the server row', () => {
    const db = withLocalSet4();
    const add = makeCommand(COMMAND_KIND.DiscardWorkout, { workoutId: TEST_ID.Workout });
    enqueueCommand(db, add, [{ table: TABLE_NAME.Sets, id: X }]);
    const issues = writeServerRows(db, [upsert(serverSet4)]);
    expect(issues.map(({ table, id }) => ({ table, id }))).toEqual([
      { table: TABLE_NAME.Sets, id: Y },
    ]);
    expect(setsOf(db)).toEqual([{ id: X, set_no: 4, reps: 5 }]);
    expect(readDeferredRows(db).map((r) => r.id)).toEqual([Y]);
    // Still held: deferred again, reported only the first time.
    expect(writeServerRows(db, [upsert(serverSet4)])).toEqual([]);
  });

  it('skips a refused row and writes the rest', () => {
    const db = withLocalSet4();
    // set_no is NOT NULL: SQLite refuses this row.
    const broken = upsert({ ...serverSet4, setNo: null } as unknown as WorkoutSet);
    const other = makeSet({ id: testUuid(403), setNo: 5 });
    const issues = writeServerRows(db, [broken, upsert(other)]);
    expect(issues.map((i) => i.id)).toEqual([Y]);
    expect(setsOf(db).map((r) => r.id)).toEqual([X, testUuid(403)]);
  });

  it('never overwrites a row a pending command wrote', () => {
    const db = withLocalSet4();
    const edit = makeCommand(COMMAND_KIND.DiscardWorkout, { workoutId: TEST_ID.Workout });
    enqueueCommand(db, edit, [{ table: TABLE_NAME.Sets, id: X }]);
    expect(writeServerRows(db, [upsert(makeSet({ id: X, setNo: 4, reps: 9 }))])).toEqual([]);
    expect(setsOf(db)).toEqual([{ id: X, set_no: 4, reps: 5 }]);
    expect(readDeferredRows(db).map((r) => r.id)).toEqual([X]);
  });
});
