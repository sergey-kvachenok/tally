import { ROW_CHANGE_OP, type RowWrite, type StoredRow } from '../../commands';
import { TABLE_NAME, type TableName } from '../../model/row-change-tables';
import type { ExerciseSet } from '../../model/exercise';
import { testIsoAt } from '../clock';
import { TEST_ID } from '../ids';
import { makeExercise, makeExerciseSet, makeSettings } from '../rows';

// The last-write-wins corpus: a stored row, the commands that reach it in order (each with the
// changes its applier wrote, all carrying the command's clientTs) and the row that must result,
// written by hand from the rule of decisions/data-model.md, never computed by either merge.
// mergeRowChange and the server's apply_row_changes both run it (decisions/deliberate-twins.md,
// Allowed, "Last-write-wins merge"). Each case names only operations its table allows.

export type MergeCommand = { readonly clientTs: string; readonly changes: readonly RowWrite[] };
export type MergeCase = {
  readonly name: string;
  /** The table of the one row the case is about. */
  readonly table: TableName;
  /** The stored row before, or null when the store has none. */
  readonly start: StoredRow | null;
  readonly commands: readonly MergeCommand[];
  /** The fields the row must then hold (the domain fields named and clientTs), or null: no row. */
  readonly expected: StoredRow | null;
};

const SETTINGS = TABLE_NAME.UserSettings;
const OWNER = TEST_ID.User;
const settingsAt = (clientTs: string): StoredRow => ({ ...makeSettings(), clientTs });
const update = (clientTs: string, patch: Readonly<Record<string, unknown>>): MergeCommand => ({
  clientTs,
  changes: [{ table: SETTINGS, op: ROW_CHANGE_OP.Update, id: OWNER, patch, clientTs }],
});

const EXERCISES = TABLE_NAME.Exercises;
const SETS = TABLE_NAME.ExerciseSets;
const setAt = (clientTs: string, fields: Partial<ExerciseSet>): StoredRow => ({
  ...makeExerciseSet(fields),
  clientTs,
});
const upsertSet = (clientTs: string, fields: Partial<ExerciseSet>): RowWrite => ({
  table: SETS,
  op: ROW_CHANGE_OP.Upsert,
  id: TEST_ID.ExerciseSet,
  row: makeExerciseSet(fields),
  clientTs,
});
const deleteSet = (clientTs: string): RowWrite => ({
  table: SETS,
  op: ROW_CHANGE_OP.Delete,
  id: TEST_ID.ExerciseSet,
  clientTs,
});

export const MERGE_CORPUS: readonly MergeCase[] = [
  {
    name: 'a newer update writes its fields and moves the clock forward',
    table: SETTINGS,
    start: settingsAt(testIsoAt(0)),
    commands: [update(testIsoAt(100), { theme: 'night' })],
    expected: { theme: 'night', defaultRestSec: 90, clientTs: testIsoAt(100) },
  },
  {
    name: 'an older update writes its fields and keeps the clock',
    table: SETTINGS,
    start: settingsAt(testIsoAt(100)),
    commands: [update(testIsoAt(50), { defaultRestSec: 60 })],
    expected: { defaultRestSec: 60, theme: 'chalk', clientTs: testIsoAt(100) },
  },
  {
    name: 'an update at the same instant writes its fields',
    table: SETTINGS,
    start: settingsAt(testIsoAt(100)),
    commands: [update(testIsoAt(100), { restTimerEnabled: false })],
    expected: { restTimerEnabled: false, clientTs: testIsoAt(100) },
  },
  {
    name: 'an update of a missing row writes nothing',
    table: SETTINGS,
    start: null,
    commands: [update(testIsoAt(100), { theme: 'night' })],
    expected: null,
  },
  {
    name: 'two changes to one row in one command: the later one wins per field',
    table: SETTINGS,
    start: settingsAt(testIsoAt(0)),
    commands: [
      {
        clientTs: testIsoAt(10),
        changes: [
          {
            table: SETTINGS,
            op: ROW_CHANGE_OP.Update,
            id: OWNER,
            patch: { theme: 'night', weightUnit: 'lb' },
            clientTs: testIsoAt(10),
          },
          {
            table: SETTINGS,
            op: ROW_CHANGE_OP.Update,
            id: OWNER,
            patch: { theme: 'clay' },
            clientTs: testIsoAt(10),
          },
        ],
      },
    ],
    expected: { theme: 'clay', weightUnit: 'lb', distanceUnit: 'km', clientTs: testIsoAt(10) },
  },
  {
    name: 'a later command with an older clock still writes its fields; the clock stays the newest',
    table: SETTINGS,
    start: settingsAt(testIsoAt(100)),
    commands: [
      update(testIsoAt(200), { theme: 'night', locale: 'en' }),
      update(testIsoAt(150), { theme: 'steel' }),
    ],
    expected: { theme: 'steel', locale: 'en', clientTs: testIsoAt(200) },
  },
  {
    name: 'an upsert of a missing row makes it, its clock the command’s',
    table: SETS,
    start: null,
    commands: [
      {
        clientTs: testIsoAt(100),
        changes: [upsertSet(testIsoAt(100), { weight: 102.5, weightUnit: 'kg', reps: 5 })],
      },
    ],
    expected: { weight: 102.5, weightUnit: 'kg', reps: 5, clientTs: testIsoAt(100) },
  },
  {
    name: 'a newer upsert writes every field, an empty one too, and moves the clock forward',
    table: SETS,
    start: setAt(testIsoAt(0), { reps: 5, position: 2 }),
    commands: [{ clientTs: testIsoAt(100), changes: [upsertSet(testIsoAt(100), { timeSec: 60 })] }],
    expected: { reps: null, position: 0, timeSec: 60, clientTs: testIsoAt(100) },
  },
  {
    name: 'an older upsert writes its fields and keeps the clock',
    table: SETS,
    start: setAt(testIsoAt(100), { reps: 5 }),
    commands: [{ clientTs: testIsoAt(50), changes: [upsertSet(testIsoAt(50), { reps: 8 })] }],
    expected: { reps: 8, clientTs: testIsoAt(100) },
  },
  {
    name: 'a newer upsert of an exercise writes every field, one it empties too',
    table: EXERCISES,
    start: { ...makeExercise({ weightStep: 2.5, weightStepUnit: 'kg' }), clientTs: testIsoAt(0) },
    commands: [
      {
        clientTs: testIsoAt(10),
        changes: [
          {
            table: EXERCISES,
            op: ROW_CHANGE_OP.Upsert,
            id: TEST_ID.Exercise,
            row: makeExercise({ name: 'Жим', restSec: 0 }),
            clientTs: testIsoAt(10),
          },
        ],
      },
    ],
    expected: { name: 'Жим', restSec: 0, weightStep: null, clientTs: testIsoAt(10) },
  },
  {
    name: 'a delete removes the row, whatever its clock',
    table: SETS,
    start: setAt(testIsoAt(100), {}),
    commands: [{ clientTs: testIsoAt(50), changes: [deleteSet(testIsoAt(50))] }],
    expected: null,
  },
  {
    name: 'a delete of a missing row does nothing',
    table: SETS,
    start: null,
    commands: [{ clientTs: testIsoAt(50), changes: [deleteSet(testIsoAt(50))] }],
    expected: null,
  },
  {
    name: 'a row made and deleted in one command is not there',
    table: SETS,
    start: null,
    commands: [
      {
        clientTs: testIsoAt(10),
        changes: [upsertSet(testIsoAt(10), {}), deleteSet(testIsoAt(10))],
      },
    ],
    expected: null,
  },
  {
    name: 'a row deleted and made again in one command is a new one: nothing of the old stays',
    table: SETS,
    start: setAt(testIsoAt(100), { reps: 5 }),
    commands: [
      {
        clientTs: testIsoAt(50),
        changes: [deleteSet(testIsoAt(50)), upsertSet(testIsoAt(50), { timeSec: 60 })],
      },
    ],
    expected: { reps: null, timeSec: 60, clientTs: testIsoAt(50) },
  },
];
