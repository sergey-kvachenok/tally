import { makeCatalog, SQUAT, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from './catalog-store';
import type { SqlValue } from './local-db';
import { EVERY_TABLE } from './testing/every-table';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { snapshotLocalDb } from './testing/snapshot';
import { writeRowChanges } from './write-row-changes';

// What the database itself refuses, written past the commands and past the writer. The values are
// literal examples of the rules, one per kind of check, never read from the schemas.

const phone = () => {
  const db = openMigratedNodeDb();
  storeShippedCatalog(db, makeCatalog(1, SQUAT));
  writeRowChanges(db, seedChanges(EVERY_TABLE));
  return db;
};

const NONE = testUuid(999);
const NEW = testUuid(998);
const bytes = new Uint8Array([97]) as unknown as SqlValue;

type Write = readonly [name: string, sql: string, ...values: SqlValue[]];

const eachOf = (writes: readonly Write[]) =>
  it.each(writes.map(([name, sql, ...values]) => [name, { sql, values }] as const));

/** The statement alone fails, and leaves everything as it was. */
const refuses = (sql: string, values: readonly SqlValue[], why: RegExp): void => {
  const db = phone();
  const before = snapshotLocalDb(db);
  expect(() => {
    db.run(sql, values);
  }).toThrow(why);
  expect(snapshotLocalDb(db)).toEqual(before);
};

const takes = (sql: string, values: readonly SqlValue[]): void => {
  const db = phone();
  db.run(sql, values);
};

const SET = 'UPDATE workout_sets SET';
const EXERCISE = 'UPDATE exercises SET';
const REST = 'UPDATE user_settings SET default_rest_sec = ?';
const START = 'UPDATE workouts SET started_at = ?';
/** The workout there is runs, so an end comes with the state. */
const END = "UPDATE workouts SET state = 'finished', finished_at = ?";
const DAY = 'UPDATE workouts SET local_day = ?';
/** Of a row no other one names. */
const ID = 'UPDATE archived_groups SET id = ?';

describe('a value outside its domain is refused', () => {
  eachOf([
    ['a word that is not on the list', "UPDATE user_settings SET theme = 'neon'"],
    ['a flag that is neither on nor off', 'UPDATE user_settings SET rest_timer_enabled = 2'],
    ['a rest shorter than the shortest', REST, 4],
    ['a rest below none', REST, -1],
    ['a rest with a part of a second', REST, 90.5],
    ['a rest that is a text', REST, 'long'],
    ['a rest past 32 bits', REST, 2_147_483_648],
    ['no repetitions', `${SET} reps = ?`, 0],
    ['a place before the first', `${SET} position = ?`, -1],
    ['a weight of three decimals', `${SET} weight = ?`, 1.005],
    ['a weight over the most of any unit', `${SET} weight = ?`, 2205.01],
    ['a weight without a bound', `${SET} weight = ?`, Number.POSITIVE_INFINITY],
    ['a weight that is a text', `${SET} weight = ?`, 'heavy'],
    ['an empty name', `${EXERCISE} name = ?`, ''],
    ['a blank name', `${EXERCISE} name = ?`, ' \u00a0\u3000\t'],
    ['a name of 61 characters', `${EXERCISE} name = ?`, '💪'.repeat(61)],
    ['a name with a NUL in it', `${EXERCISE} name = ?`, 'a\u0000b'],
    ['a name that is bytes', `${EXERCISE} name = ?`, bytes],
    ['no name', `${EXERCISE} name = ?`, null],
    ['an id that is a word', ID, 'chest'],
    ['an id of no version', ID, '00000000-0000-0000-8000-000000000001'],
    ['an id of version 9', ID, '00000000-0000-9000-8000-000000000001'],
    ['an id of another variant', ID, '00000000-0000-4000-c000-000000000001'],
    ['an id with a tail after a NUL', ID, `${NEW}\u0000x`],
    ['a time that is a word', START, 'bad'],
    ['a time that is now', START, 'now'],
    ['a time in another form', START, '2026-01-05 10:00:00'],
    ['a time without milliseconds', START, '2026-01-05T10:00:00Z'],
    ['a time of another zone', START, '2026-01-05T10:00:00.000+03:00'],
    ['a time of the year 0', START, '0000-01-05T10:00:00.000Z'],
    ['a day there is not', START, '2026-02-29T10:00:00.000Z'],
    ['an hour there is not', START, '2026-01-05T24:00:00.000Z'],
    ['no start', START, null],
    ['a state there is not', "UPDATE workouts SET state = 'paused'"],
    ['no state', 'UPDATE workouts SET state = NULL'],
    ['a day of the calendar there is not', DAY, '2026-02-29'],
    ['a day with a time', DAY, '2026-01-05T10:00:00.000Z'],
    ['a day in another form', DAY, '2026-1-5'],
    ['a day that is a word', DAY, 'today'],
    ['a day with a tail after a NUL', DAY, '2026-01-05\u0000x'],
    ['a day of the year 0', DAY, '0000-01-05'],
    ['no day', DAY, null],
  ])('%s', (_name, { sql, values }) => {
    refuses(sql, values, /CHECK constraint failed|NOT NULL constraint failed/);
  });

  eachOf([
    ['no rest', REST, 0],
    ['the shortest rest', REST, 5],
    ['the most of any unit', `${SET} weight = ?`, 2205],
    ['the least added weight', `${SET} weight = ?`, -660],
    ['two decimals', `${SET} weight = ?`, 102.35],
    ['a name of 60 characters', `${EXERCISE} name = ?`, '💪'.repeat(60)],
    ['the last moment there is', START, '9999-12-31T23:59:59.999Z'],
    ['the first one', START, '0001-01-01T00:00:00.000Z'],
    ['an id in capitals', ID, 'ABCDEF00-0000-7000-B000-00000000000A'],
    ['the first id there is', ID, '00000000-0000-0000-0000-000000000000'],
    ['the last one', ID, 'ffffffff-ffff-ffff-ffff-ffffffffffff'],
    ['a leap day', START, '2028-02-29T10:00:00.000Z'],
    ['an end at the start', END, testIsoAt(0)],
    ['a finished workout whose end is unknown', END, null],
    ['a leap day of a workout', DAY, '2028-02-29'],
    ['the first day there is', DAY, '0001-01-01'],
  ])('and taken inside it: %s', (_name, { sql, values }) => {
    takes(sql, values);
  });
});

describe('columns that contradict each other are refused', () => {
  eachOf([
    ['an end before the start', END, testIsoAt(-1)],
    ['an end of a running workout', 'UPDATE workouts SET finished_at = ?', testIsoAt(60)],
    ['an own step chosen and not there', `${EXERCISE} uses_own_weight_step = 1`],
    ['a step without its unit', `${EXERCISE} weight_step = 2.5`],
    [
      'the own equipment and one of the list',
      `${EXERCISE} uses_own_equipment = 1, own_equipment = 'x', equipment = 'cable'`,
    ],
    ['a weight without its unit', 'UPDATE exercise_sets SET weight = 0'],
    ['an edited group that is not said to be', "UPDATE exercise_edits SET muscle_group = 'chest'"],
    ['a card of two exercises', "UPDATE workout_exercises SET exercise_slug = 'squat'"],
    ['a card of none', 'UPDATE workout_exercises SET exercise_id = NULL'],
    [
      'a row of the archive of two exercises',
      'UPDATE archived_exercises SET exercise_id = ?',
      TEST_ID.Exercise,
    ],
    ['a row of the archive of none', 'UPDATE archived_exercises SET exercise_slug = NULL'],
    ['a place of two groups', "UPDATE group_places SET muscle_group = 'chest'"],
  ])('%s', (_name, { sql, values }) => {
    refuses(sql, values, /CHECK constraint failed/);
  });
});

describe('a row that names one that is not there is refused', () => {
  eachOf([
    ['the own exercise of a card', 'UPDATE workout_exercises SET exercise_id = ?', NONE],
    [
      'the catalog exercise of a card',
      'UPDATE workout_exercises SET exercise_id = NULL, exercise_slug = ?',
      'flying',
    ],
    ['the workout of a card', 'UPDATE workout_exercises SET workout_id = ?', NONE],
    ['the card of a set', `${SET} workout_exercise_id = ?`, NONE],
    ['the exercise of a set', 'UPDATE exercise_sets SET exercise_id = ?', NONE],
    ['the edits of a set', 'UPDATE exercise_edit_sets SET edits_id = ?', NONE],
    ['the exercise of the edits', 'UPDATE exercise_edits SET exercise_slug = ?', 'flying'],
    ['the exercise in the archive', 'UPDATE archived_exercises SET exercise_slug = ?', 'flying'],
    [
      'the own exercise in the archive',
      'UPDATE archived_exercises SET exercise_slug = NULL, exercise_id = ?',
      NONE,
    ],
    ['the group of an exercise', `${EXERCISE} own_group_id = ?`, NONE],
    [
      'the group of the edits',
      'UPDATE exercise_edits SET changes_group = 1, own_group_id = ?',
      NONE,
    ],
    ['the group of a place', 'UPDATE group_places SET own_group_id = ?', NONE],
    ['the group in the archive', 'UPDATE archived_groups SET own_group_id = ?', NONE],
    ['the exercise of a name', 'UPDATE catalog_exercise_names SET exercise_slug = ?', 'flying'],
    [
      'the exercise of a synonym',
      "INSERT INTO catalog_exercise_synonyms VALUES (?, 'ru', 'x')",
      'flying',
    ],
    ['a delete of an exercise a card names', 'DELETE FROM exercises'],
    ['a delete of a group its rows name', 'DELETE FROM own_groups'],
    ['a delete of a catalog exercise the user has rows of', 'DELETE FROM catalog_exercises'],
  ])('%s', (_name, { sql, values }) => {
    refuses(sql, values, /FOREIGN KEY constraint failed/);
  });

  it('at the end of the transaction, so the order of its rows does not matter', () => {
    const db = phone();
    db.transaction(() => {
      db.run(`${EXERCISE} own_group_id = ?`, [NEW]);
      db.run("INSERT INTO own_groups (id, name) VALUES (?, 'x')", [NEW]);
    });
    const before = snapshotLocalDb(db);
    expect(() => {
      db.transaction(() => {
        db.run(REST, [30]);
        db.run(`${EXERCISE} own_group_id = ?`, [NONE]);
      });
    }).toThrow('FOREIGN KEY constraint failed');
    expect(snapshotLocalDb(db)).toEqual(before);
    db.transaction(() => {
      db.run(REST, [30]);
    });
  });

  it('and an own exercise in the archive is not deleted, nor is there twice', () => {
    const db = phone();
    db.run('DELETE FROM workouts');
    db.run('UPDATE archived_exercises SET exercise_slug = NULL, exercise_id = ?', [
      TEST_ID.Exercise,
    ]);
    const before = snapshotLocalDb(db);
    expect(() => {
      db.run('DELETE FROM exercises');
    }).toThrow('FOREIGN KEY constraint failed');
    expect(() => {
      db.run(again('archived_exercises', 'exercise_id'), [NEW]);
    }).toThrow('UNIQUE constraint failed: archived_exercises.exercise_id');
    expect(snapshotLocalDb(db)).toEqual(before);
    db.run('DELETE FROM archived_exercises');
    db.run('DELETE FROM exercises');
  });

  it('and a deleted workout takes its cards and their sets with it', () => {
    const db = phone();
    db.run('DELETE FROM workouts');
    const { workout_exercises, workout_sets, exercises } = snapshotLocalDb(db);
    expect([workout_exercises, workout_sets, exercises?.length]).toEqual([[], [], 1]);
  });
});

/** The row of a table once more, under another key. */
const again = (table: string, columns: string): string =>
  `INSERT INTO ${table} (id, ${columns}) SELECT ?, ${columns} FROM ${table}`;

describe('a second one of what there is one of is refused', () => {
  eachOf([
    ['running workout', again('workouts', 'state, started_at, finished_at, local_day'), NEW],
    ['place of a group', again('group_places', 'muscle_group, own_group_id, position'), NEW],
    ['row of a group in the archive', again('archived_groups', 'muscle_group, own_group_id'), NEW],
    ['row of an exercise in the archive', again('archived_exercises', 'exercise_slug'), NEW],
    ['row with the same key', "INSERT INTO own_groups SELECT id, 'x' FROM own_groups"],
  ])('%s', (_name, { sql, values }) => {
    refuses(sql, values, /UNIQUE constraint failed/);
  });

  it.each([
    ['place', 'group_places', ', position', ', 0'],
    ['row in the archive', 'archived_groups', '', ''],
  ])('%s of a group, own or of the list', (_name, table, column, value) => {
    const db = phone();
    db.run(`DELETE FROM ${table}`);
    const groups = [
      ['chest', null],
      [null, TEST_ID.OwnGroup],
    ];
    const insert = (first: number): void => {
      for (const [n, group] of groups.entries()) {
        db.run(
          `INSERT INTO ${table} (id, muscle_group, own_group_id${column}) VALUES (?, ?, ?${value})`,
          [testUuid(first + n), ...group],
        );
      }
    };
    insert(900);
    expect(() => {
      insert(910);
    }).toThrow(`UNIQUE constraint failed: ${table}.muscle_group`);
    groups.shift();
    expect(() => {
      insert(920);
    }).toThrow(`UNIQUE constraint failed: ${table}.own_group_id`);
  });

  it('row of the edits of an exercise', () => {
    const db = phone();
    db.exec('CREATE TEMP TABLE copy AS SELECT * FROM exercise_edits');
    db.run('UPDATE copy SET id = ?', [NEW]);
    expect(() => {
      db.run('INSERT INTO exercise_edits SELECT * FROM copy');
    }).toThrow('UNIQUE constraint failed: exercise_edits.exercise_slug');
  });

  it('row of the settings, under the key of the first or another', () => {
    const db = phone();
    db.exec('CREATE TEMP TABLE copy AS SELECT * FROM user_settings');
    const insert = () => {
      db.run('INSERT INTO user_settings SELECT * FROM copy');
    };
    expect(insert).toThrow('UNIQUE constraint failed');
    db.run('UPDATE copy SET id = ?', ['tablet']);
    expect(insert).toThrow('CHECK constraint failed');
  });

  it('but a finished workout stands beside the running one, and places without that kind of group', () => {
    const db = phone();
    const start = '2026-01-01T10:00:00.000Z';
    const insert = "INSERT INTO workouts VALUES (?, 'finished', ?, ?, '2026-01-01')";
    db.run(insert, [NEW, start, '2026-01-01T11:00:00.000Z']);
    // Nor does an end that is unknown make a workout run.
    db.run(insert, [NONE, start, null]);
    for (const [n, group] of ['chest', 'core'].entries()) {
      db.run('INSERT INTO group_places VALUES (?, ?, NULL, 0)', [testUuid(900 + n), group]);
    }
  });
});
