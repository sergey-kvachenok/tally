import { ROW_CHANGE_OP, type RowWrite, type StoredRow } from '../../commands';
import { TABLE_NAME } from '../../model/row-change-tables';
import { testIsoAt } from '../clock';
import { TEST_ID } from '../ids';
import { makeSettings } from '../rows';

// The last-write-wins corpus: a stored row, the commands that reach it in order (each with the
// changes its applier wrote, all carrying the command's clientTs) and the row that must result,
// written by hand from the rule of decisions/data-model.md, never computed by either merge.
// mergeRowChange and the server's apply_row_changes both run it (decisions/deliberate-twins.md,
// Allowed, "Last-write-wins merge"). Each case names only operations its table allows.

export type MergeCommand = { readonly clientTs: string; readonly changes: readonly RowWrite[] };
export type MergeCase = {
  readonly name: string;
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

export const MERGE_CORPUS: readonly MergeCase[] = [
  {
    name: 'a newer update writes its fields and moves the clock forward',
    start: settingsAt(testIsoAt(0)),
    commands: [update(testIsoAt(100), { theme: 'night' })],
    expected: { theme: 'night', defaultRestSec: 90, clientTs: testIsoAt(100) },
  },
  {
    name: 'an older update writes its fields and keeps the clock',
    start: settingsAt(testIsoAt(100)),
    commands: [update(testIsoAt(50), { defaultRestSec: 60 })],
    expected: { defaultRestSec: 60, theme: 'chalk', clientTs: testIsoAt(100) },
  },
  {
    name: 'an update at the same instant writes its fields',
    start: settingsAt(testIsoAt(100)),
    commands: [update(testIsoAt(100), { restTimerEnabled: false })],
    expected: { restTimerEnabled: false, clientTs: testIsoAt(100) },
  },
  {
    name: 'an update of a missing row writes nothing',
    start: null,
    commands: [update(testIsoAt(100), { theme: 'night' })],
    expected: null,
  },
  {
    name: 'two changes to one row in one command: the later one wins per field',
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
    start: settingsAt(testIsoAt(100)),
    commands: [
      update(testIsoAt(200), { theme: 'night', locale: 'en' }),
      update(testIsoAt(150), { theme: 'steel' }),
    ],
    expected: { theme: 'steel', locale: 'en', clientTs: testIsoAt(200) },
  },
];
