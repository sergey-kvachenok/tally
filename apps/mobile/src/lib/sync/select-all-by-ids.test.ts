import { TABLE_NAME } from '@tally/shared/model';
import { testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { SELECT_BY_IDS_CHUNK } from './constants';
import { selectAllByIds } from './select-all-by-ids';
import type { SelectByIds } from './supabase-gateway';

describe('selectAllByIds', () => {
  it('asks for at most SELECT_BY_IDS_CHUNK ids per request and joins the rows', async () => {
    const ids = Array.from({ length: SELECT_BY_IDS_CHUNK * 2 + 5 }, (_, n) => testUuid(n));
    const sizes: number[] = [];
    const select: SelectByIds = (_table, chunk) => {
      sizes.push(chunk.length);
      return Promise.resolve({ ok: true, rows: chunk.map((id) => ({ id })) });
    };
    const result = await selectAllByIds(select, TABLE_NAME.UserSettings, ids);
    expect(sizes).toEqual([SELECT_BY_IDS_CHUNK, SELECT_BY_IDS_CHUNK, 5]);
    expect(result.ok && result.rows.length).toBe(ids.length);
  });

  it('stops at the first failed request', async () => {
    let calls = 0;
    const select: SelectByIds = () => {
      calls += 1;
      return Promise.resolve({ ok: false, detail: 'offline' });
    };
    const ids = Array.from({ length: SELECT_BY_IDS_CHUNK + 1 }, (_, n) => testUuid(n));
    expect(await selectAllByIds(select, TABLE_NAME.UserSettings, ids)).toEqual({
      ok: false,
      detail: 'offline',
    });
    expect(calls).toBe(1);
  });
});
