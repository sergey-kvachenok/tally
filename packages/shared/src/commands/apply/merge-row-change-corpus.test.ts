import { describe, expect, it } from 'vitest';

import { TABLE_OPS } from '../../model/row-change-tables';
import { MERGE_CORPUS } from '../../testing/corpora';
import { mergeRowChange, type StoredRow } from './merge-row-change';

// The phone's half of the last-write-wins twin: mergeRowChange gives every row of the corpus.
// The server's half: supabase/tests/merge-corpus.test.ts.

describe('mergeRowChange on the corpus', () => {
  it.each(MERGE_CORPUS.map((entry) => [entry.name, entry]))('%s', (_name, entry) => {
    let row: StoredRow | undefined = entry.start ?? undefined;
    for (const command of entry.commands) {
      for (const change of command.changes) {
        expect(TABLE_OPS[change.table] as readonly string[]).toContain(change.op);
        row = mergeRowChange(row, change);
      }
    }
    if (entry.expected === null) expect(row).toBeUndefined();
    else expect(row).toMatchObject(entry.expected);
  });
});
