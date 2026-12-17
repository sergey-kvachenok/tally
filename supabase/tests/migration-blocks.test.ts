import { describe, expect, it } from 'vitest';

import { generatedBlocks } from '../schema/generated-blocks';
import { blocksOf, renderBlock, renderMigrations } from '../schema/migration-blocks';
import { storedInstantFunctionSql } from '../schema/stored-instant';

// The marker grammar has one owner: what renderBlock writes, blocksOf reads back.

const blocks = [...generatedBlocks()].map(([name, body]) => renderBlock(name, body));
const [first] = [...generatedBlocks()];
if (first === undefined) throw new Error('Nothing is generated');
const block = renderBlock(...first);
const lastLine = block.split('\n').length - 1;

describe('the generated blocks', () => {
  it('are parsed back as the block of their name', () => {
    expect(blocksOf('round-trip', `-- before\n${block}\n-- after`)).toEqual([
      { table: first[0], first: 1, last: lastLine + 1 },
    ]);
  });

  it('render to themselves', () => {
    const file = { name: 'round-trip.sql', text: `-- before\n${blocks.join('\n\n')}\n` };
    expect(renderMigrations([file])).toEqual([file]);
  });

  it('refuse a marker without its partner', () => {
    const [opening] = block.split('\n');
    expect(() => blocksOf('unclosed', `${String(opening)}\n-- after`)).toThrow();
    expect(() => blocksOf('reversed', block.split('\n').reverse().join('\n'))).toThrow();
  });
});

describe('the stored-instant function', () => {
  it('has no rendering for a precision other than milliseconds', () => {
    expect(() => storedInstantFunctionSql(6)).toThrow(TypeError);
  });
});
