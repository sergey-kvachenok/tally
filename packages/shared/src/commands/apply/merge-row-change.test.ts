import { describe, expect, it } from 'vitest';

import { TABLE_NAME } from '../../model/row-change-tables';
import { createMemoryModel, makeSettings, TEST_ID, testIsoAt } from '../../testing';
import { mergeRowChange } from './merge-row-change';

const NEWER = testIsoAt(100);
const OLDER = testIsoAt(50);
const settings = makeSettings({ defaultRestSec: 90, restTimerEnabled: true });
const row = { ...settings, createdAt: testIsoAt(0), clientTs: NEWER, updatedAt: NEWER };
const T = TABLE_NAME.UserSettings;

describe('mergeRowChange (last write wins)', () => {
  it('an older update writes only its fields and never rolls the clock back', () => {
    const next = mergeRowChange(row, {
      table: T,
      op: 'update',
      id: TEST_ID.User,
      patch: { defaultRestSec: 60 },
      clientTs: OLDER,
    });
    expect(next).toMatchObject({
      defaultRestSec: 60,
      restTimerEnabled: true,
      clientTs: NEWER,
      updatedAt: NEWER,
    });
  });

  it('a newer update moves the clock forward', () => {
    const later = testIsoAt(200);
    const next = mergeRowChange(row, {
      table: T,
      op: 'update',
      id: TEST_ID.User,
      patch: { restTimerEnabled: false },
      clientTs: later,
    });
    expect(next).toMatchObject({ restTimerEnabled: false, defaultRestSec: 90, clientTs: later });
  });

  it('an update of a missing row changes nothing; delete removes the row', () => {
    const update = {
      table: T,
      op: 'update',
      id: TEST_ID.User,
      patch: { restTimerEnabled: false },
      clientTs: OLDER,
    } as const;
    expect(mergeRowChange(undefined, update)).toBeUndefined();
    expect(
      mergeRowChange(row, { table: T, op: 'delete', id: TEST_ID.User, clientTs: OLDER }),
    ).toBeUndefined();
  });

  it('an upsert over an existing row keeps its createdAt', () => {
    const next = mergeRowChange(row, {
      table: T,
      op: 'upsert',
      id: TEST_ID.User,
      row: makeSettings({ defaultRestSec: 30 }),
      clientTs: OLDER,
    });
    expect(next).toMatchObject({ defaultRestSec: 30, createdAt: row.createdAt, clientTs: NEWER });
  });

  it('the memory model commits with the same rule', () => {
    const model = createMemoryModel({ [TABLE_NAME.UserSettings]: [row] });
    model.commit([
      {
        table: T,
        op: 'update',
        id: TEST_ID.User,
        patch: { restTimerEnabled: false },
        clientTs: OLDER,
      },
    ]);
    expect(model.getSettings(TEST_ID.User)).toMatchObject({
      restTimerEnabled: false,
      defaultRestSec: 90,
      clientTs: NEWER,
    });
  });
});
