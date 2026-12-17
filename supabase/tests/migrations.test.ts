import { afterAll, describe, expect, it } from 'vitest';

import { projectMajorVersion } from '../schema/project-config';
import { SchemaDb } from './harness';

const VERSION_NUM_PER_MAJOR = 10_000;

describe('the migrations', () => {
  let db: SchemaDb | undefined;
  afterAll(async () => db?.close());

  it('replay on an empty embedded PostgreSQL of the project major version without error', async () => {
    db = await SchemaDb.create();
    const [row] = await db.admin(`select current_setting('server_version_num')::int as version`);
    expect(Math.floor(Number(row?.version) / VERSION_NUM_PER_MAJOR)).toBe(projectMajorVersion());
  });
});
