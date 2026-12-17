import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { generatedBlocks } from './generated-blocks';

// The generated blocks inside the migrations: each generated piece of the server schema
// (generated-blocks.ts) between two marker lines, in the migration of its topic. The generator
// rewrites the blocks and nothing else; tests/table-shape.test.ts compares them and never writes.
// How a shape change reaches a database after the first install: .claude/rules/supabase.md.

export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/', import.meta.url));

export type MigrationFile = { readonly name: string; readonly text: string };

const BEGIN_TOKEN = 'generated:begin';
const END_TOKEN = 'generated:end';
const BEGIN = `-- ${BEGIN_TOKEN}`;
const END = `-- ${END_TOKEN}`;
const NOTE = '(generated; never edit by hand)';
const NAME = '[a-z][a-z0-9_]*';

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The only forms a marker line may take: the opening one with or without its note. */
const BEGIN_LINE = new RegExp(`^${escaped(BEGIN)} (${NAME})(?: ${escaped(NOTE)})?$`);
const END_LINE = new RegExp(`^${escaped(END)} (${NAME})$`);

/** A generated block: its name and the indexes of its two marker lines. */
export type Block = { readonly table: string; readonly first: number; readonly last: number };
type Marker = { readonly opens: boolean; readonly table: string };

/**
 * The marker a line holds, if any. A line that mentions a marker token but is not exactly a
 * marker (another delimiter, trailing text, no name) is refused rather than ignored.
 */
const markerOf = (line: string): Marker | null => {
  if (!line.includes(BEGIN_TOKEN) && !line.includes(END_TOKEN)) return null;
  const opening = BEGIN_LINE.exec(line)?.[1];
  if (opening !== undefined) return { opens: true, table: opening };
  const closing = END_LINE.exec(line)?.[1];
  if (closing !== undefined) return { opens: false, table: closing };
  throw new Error(`Not a well-formed generated marker: ${JSON.stringify(line)}`);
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

/** A generated block, markers included. */
export const renderBlock = (name: string, body: string): string =>
  [`${BEGIN} ${name} ${NOTE}`, body, `${END} ${name}`].join('\n');

/** The migrations in the order the Supabase CLI applies them. */
export const readMigrations = (): MigrationFile[] =>
  readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(MIGRATIONS_DIR, name), 'utf8') }));

/**
 * The migrations with every generated block rendered anew. It throws when a block names nothing
 * generated, a marker has no partner, or a generated piece has no block or more than one.
 */
export const renderMigrations = (files: readonly MigrationFile[]): MigrationFile[] => {
  const bodies = generatedBlocks();
  const blocksPerName = new Map<string, number>();
  const rendered = files.map((file) => {
    const lines = file.text.split('\n');
    for (const block of blocksOf(file.name, file.text).reverse()) {
      const body = bodies.get(block.table);
      if (body === undefined) throw new Error(`${file.name}: nothing generated is ${block.table}`);
      blocksPerName.set(block.table, (blocksPerName.get(block.table) ?? 0) + 1);
      lines.splice(block.first, block.last - block.first + 1, renderBlock(block.table, body));
    }
    return { name: file.name, text: lines.join('\n') };
  });
  for (const name of bodies.keys()) {
    const count = blocksPerName.get(name) ?? 0;
    if (count !== 1) throw new Error(`${name} has ${String(count)} generated blocks; it needs one`);
  }
  return rendered;
};
