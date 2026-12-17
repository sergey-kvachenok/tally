import { TABLE_NAME, userSettingsSchema } from '@tally/shared/model';
import { makeSettings } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { camelOf, snakeOf } from './column-case';
import { fromSqlRow, toSqlRow } from './row-mapper';
import { columnNamesOf } from './schema/column-spec';

describe('row mapper', () => {
  it('converts keys both ways', () => {
    expect(snakeOf('defaultRestSec')).toBe('default_rest_sec');
    expect(camelOf('default_rest_sec')).toBe('defaultRestSec');
  });

  it('round-trips a settings row with booleans as 0/1', () => {
    const settings = makeSettings({ restTimerEnabled: false });
    const sql = toSqlRow(settings);
    expect(sql[columnNamesOf(userSettingsSchema).restTimerEnabled]).toBe(0);
    expect(fromSqlRow(TABLE_NAME.UserSettings, sql)).toEqual(settings);
  });

  it('refuses a nested value instead of storing it', () => {
    expect(() => toSqlRow({ id: 'x', nested: { a: 1 } })).toThrow(TypeError);
  });
});
