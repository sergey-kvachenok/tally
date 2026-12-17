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
const BLOCK = /^-- generated:begin (\S+)[^\n]*\n[\s\S]*?^-- generated:end \1$/gm;
const MARKER = /^-- generated:(?:begin|end)\b/gm;

const renderBlock = (shape: ServerTableShape): string =>
  [
    `${BEGIN} ${shape.name} (rendered from its Zod row schema; never edit by hand)`,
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
    let blocks = 0;
    const text = file.text.replace(BLOCK, (_block, table: string) => {
      const shape = shapes.get(table);
      if (shape === undefined)
        throw new Error(`${file.name}: no row schema for the block ${table}`);
      blocks += 1;
      blocksPerTable.set(table, (blocksPerTable.get(table) ?? 0) + 1);
      return renderBlock(shape);
    });
    if ((file.text.match(MARKER)?.length ?? 0) !== blocks * 2) {
      throw new Error(`${file.name}: a generated marker has no partner`);
    }
    return { name: file.name, text };
  });
  for (const name of shapes.keys()) {
    const count = blocksPerTable.get(name) ?? 0;
    if (count !== 1) throw new Error(`${name} has ${String(count)} generated blocks; it needs one`);
  }
  return rendered;
};
