import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createTableSql } from './postgres-ddl';
import { SERVER_TABLE_SHAPES, type ServerTableShape } from './server-tables';

// The generated blocks inside the migrations: each server table's `create table`, rendered from
// its row schema between two marker lines, in the migration of its topic. The generator rewrites
// the blocks and nothing else; tests/table-shape.test.ts compares them and never writes. How a
// shape change reaches a database after the first install: .claude/rules/supabase.md.

export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/', import.meta.url));
/** The schema the client-facing tables live in. */
export const SERVER_SCHEMA = 'public';

export type MigrationFile = { readonly name: string; readonly text: string };

const BEGIN = '-- generated:begin';
const END = '-- generated:end';
const NOTE = '(rendered from its Zod row schema; never edit by hand)';

/** A generated block: its table and the indexes of its two marker lines. */
export type Block = { readonly table: string; readonly first: number; readonly last: number };
type Marker = { readonly opens: boolean; readonly table: string };

/** The marker a line holds, if any; a marker without a table is refused. */
const markerOf = (line: string): Marker | null => {
  for (const [marker, opens] of [
    [BEGIN, true],
    [END, false],
  ] as const) {
    const rest = line.slice(marker.length);
    if (!line.startsWith(marker) || (rest !== '' && !rest.startsWith(' '))) continue;
    const table = rest.trim().split(' ')[0] ?? '';
    if (table === '') throw new Error(`A generated marker names no table: ${line}`);
    return { opens, table };
  }
  return null;
};

/** The one parser of the markers: every block of a migration text, refusing unpartnered ones. */
export const blocksOf = (name: string, text: string): Block[] => {
  const blocks: Block[] = [];
  let open: { readonly table: string; readonly first: number } | null = null;
  for (const [index, line] of text.split('\n').entries()) {
    const marker = markerOf(line);
    if (marker === null) continue;
    if (marker.opens && open === null) {
      open = { table: marker.table, first: index };
    } else if (!marker.opens && open?.table === marker.table) {
      blocks.push({ table: open.table, first: open.first, last: index });
      open = null;
    } else {
      throw new Error(`${name}: line ${String(index + 1)} has no partner marker`);
    }
  }
  if (open !== null) throw new Error(`${name}: a generated block is not closed`);
  return blocks;
};

/** The block of a server table, markers included. */
export const renderBlock = (shape: ServerTableShape): string =>
  [
    `${BEGIN} ${shape.name} ${NOTE}`,
    createTableSql(SERVER_SCHEMA, shape.name, shape.columns),
    `${END} ${shape.name}`,
  ].join('\n');

/** The migrations in the order the Supabase CLI applies them. */
export const readMigrations = (): MigrationFile[] =>
  readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(MIGRATIONS_DIR, name), 'utf8') }));

/**
 * The migrations with every generated block rendered anew from its row schema. It throws when a
 * block names a table without a row schema, a marker has no partner, or a server table has no
 * block or more than one.
 */
export const renderMigrations = (files: readonly MigrationFile[]): MigrationFile[] => {
  const shapes = new Map(SERVER_TABLE_SHAPES.map((shape) => [shape.name as string, shape]));
  const blocksPerTable = new Map<string, number>();
  const rendered = files.map((file) => {
    const lines = file.text.split('\n');
    for (const block of blocksOf(file.name, file.text).reverse()) {
      const shape = shapes.get(block.table);
      if (shape === undefined) throw new Error(`${file.name}: no row schema for ${block.table}`);
      blocksPerTable.set(block.table, (blocksPerTable.get(block.table) ?? 0) + 1);
      lines.splice(block.first, block.last - block.first + 1, renderBlock(shape));
    }
    return { name: file.name, text: lines.join('\n') };
  });
  for (const name of shapes.keys()) {
    const count = blocksPerTable.get(name) ?? 0;
    if (count !== 1) throw new Error(`${name} has ${String(count)} generated blocks; it needs one`);
  }
  return rendered;
};
