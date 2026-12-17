import { describe, expect, it } from 'vitest';

import { blocksOf, renderBlock, renderMigrations } from '../schema/migration-blocks';
import { SERVER_TABLE_SHAPES } from '../schema/server-tables';

// The marker grammar has one owner: what renderBlock writes, blocksOf reads back.

const [shape] = SERVER_TABLE_SHAPES;
if (shape === undefined) throw new Error('There is no server table to render');
const block = renderBlock(shape);
const lastLine = block.split('\n').length - 1;

describe('the generated blocks', () => {
  it('are parsed back as the block of their table', () => {
    expect(blocksOf('round-trip', `-- before\n${block}\n-- after`)).toEqual([
      { table: shape.name, first: 1, last: lastLine + 1 },
    ]);
  });

  it('render to themselves', () => {
    const text = `-- before\n${SERVER_TABLE_SHAPES.map(renderBlock).join('\n\n')}\n`;
    const file = { name: 'round-trip.sql', text };
    expect(renderMigrations([file])).toEqual([file]);
  });

  it('refuse a marker without its partner', () => {
    const [opening] = block.split('\n');
    expect(() => blocksOf('unclosed', `${String(opening)}\n-- after`)).toThrow();
    expect(() => blocksOf('reversed', block.split('\n').reverse().join('\n'))).toThrow();
  });
});
