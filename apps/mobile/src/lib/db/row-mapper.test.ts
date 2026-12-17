import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { camelOf, snakeOf } from './column-case';
import { camelizeRecord, fromSqlRow, toSqlRow } from './row-mapper';

describe('row mapper', () => {
  it('converts keys both ways', () => {
    expect(snakeOf('defaultRestSec')).toBe('default_rest_sec');
    expect(camelOf('default_rest_sec')).toBe('defaultRestSec');
  });

  it('round-trips a settings row with booleans as 0/1', () => {
    const settings = makeSettings({ soundEnabled: false });
    const sql = toSqlRow(settings);
    expect(sql.sound_enabled).toBe(0);
    expect(sql.progression_enabled).toBe(1);
    expect(fromSqlRow(TABLE_NAME.UserSettings, sql)).toEqual(settings);
  });

  it('round-trips the overtime signal, null included (off)', () => {
    for (const overtimeSignalSec of [15, null]) {
      const settings = makeSettings({ overtimeSignalSec });
      const sql = toSqlRow(settings);
      expect(sql.overtime_signal_sec).toBe(overtimeSignalSec);
      expect(fromSqlRow(TABLE_NAME.UserSettings, sql)).toEqual(settings);
    }
  });

  it('refuses a nested value instead of storing it', () => {
    expect(() => toSqlRow({ id: 'x', nested: { a: 1 } })).toThrow(TypeError);
  });

  it('camelizes server JSON without touching values', () => {
    expect(camelizeRecord({ sound_enabled: true, user_id: 'u' })).toEqual({
      soundEnabled: true,
      userId: 'u',
    });
  });
});
