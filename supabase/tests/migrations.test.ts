import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

// The project's PostgreSQL major version (supabase/config.toml), which the embedded one must be.
const CONFIG = readFileSync(join(import.meta.dirname, '..', 'config.toml'), 'utf8');
const MAJOR_VERSION = /^major_version = (\d+)$/m.exec(CONFIG)?.[1];
const VERSION_NUM_PER_MAJOR = 10_000;

describe('the migrations', () => {
  let db: SchemaDb | undefined;
  afterAll(async () => db?.close());

  it('replay on an empty embedded PostgreSQL of the project major version without error', async () => {
    db = await SchemaDb.create();
    const [row] = await db.admin(`select current_setting('server_version_num')::int as version`);
    expect(MAJOR_VERSION).toBeDefined();
    expect(Math.floor(Number(row?.version) / VERSION_NUM_PER_MAJOR)).toBe(Number(MAJOR_VERSION));
  });
});
