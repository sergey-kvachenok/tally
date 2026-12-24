import { readFileSync } from 'node:fs';

import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { replayedDatabase } from '../schema/replayed-database';
import {
  GENERATED_METADATA_FILE,
  readAllowlist,
  renderedMetadataModule,
} from '../schema/row-change-metadata';

// The client's row-change metadata has one owner, the SQL allowlist and the tables' keys
// (.claude/rules/supabase.md, "The client's row-change metadata is generated from SQL"): the committed
// module must be what the replayed migrations give, and a key, an owner, a cascade or an operation the
// client cannot carry stops it.

const ALLOWLIST_AS = (values: string) => `
  create or replace function public.cmd_row_change_tables()
  returns table (table_name text, ops text[]) language sql immutable set search_path = ''
  as $$ values ${values} $$`;

describe('the generated row-change metadata', () => {
  it('is the module the replayed allowlist and primary keys give', async () => {
    const committed = readFileSync(GENERATED_METADATA_FILE, 'utf8');
    expect(committed, `${GENERATED_METADATA_FILE} is stale: regenerate it`).toBe(
      await renderedMetadataModule(),
    );
  });
});

describe('reading the allowlist', () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = await replayedDatabase();
  });
  afterAll(async () => pg.close());

  it('gives at this head the settings, updated only, the groups, the exercises and their edits with their sets, the archive and the workouts', async () => {
    expect(await readAllowlist(pg)).toEqual([
      {
        table: 'archived_exercises',
        ops: ['upsert', 'delete'],
        key: ['id'],
        owner: ['user_id'],
        unique: [['user_id', 'exercise_slug']],
        partial: [],
        cascade: [],
      },
      {
        table: 'archived_groups',
        ops: ['upsert', 'delete'],
        key: ['id'],
        owner: ['user_id'],
        unique: [
          ['user_id', 'muscle_group'],
          ['user_id', 'own_group_id'],
        ],
        partial: [],
        cascade: [],
      },
      {
        table: 'exercise_edit_sets',
        ops: ['upsert', 'delete'],
        key: ['id'],
        owner: ['user_id'],
        unique: [],
        partial: [],
        cascade: [{ column: 'edits_id', parent: 'exercise_edits' }],
      },
      {
        table: 'exercise_edits',
        ops: ['upsert'],
        key: ['id'],
        owner: ['user_id'],
        unique: [['user_id', 'exercise_slug']],
        partial: [],
        cascade: [],
      },
      {
        table: 'exercise_sets',
        ops: ['upsert', 'delete'],
        key: ['id'],
        owner: ['user_id'],
        unique: [],
        partial: [],
        cascade: [{ column: 'exercise_id', parent: 'exercises' }],
      },
      {
        table: 'exercises',
        ops: ['upsert', 'delete'],
        key: ['id'],
        owner: ['user_id'],
        unique: [],
        partial: [],
        cascade: [],
      },
      {
        table: 'group_places',
        ops: ['upsert'],
        key: ['id'],
        owner: ['user_id'],
        unique: [
          ['user_id', 'muscle_group'],
          ['user_id', 'own_group_id'],
        ],
        partial: [],
        cascade: [],
      },
      {
        table: 'own_groups',
        ops: ['upsert'],
        key: ['id'],
        owner: ['user_id'],
        unique: [],
        partial: [],
        cascade: [],
      },
      {
        table: 'user_settings',
        ops: ['update'],
        key: ['user_id'],
        owner: ['user_id'],
        unique: [],
        partial: [],
        cascade: [],
      },
      {
        table: 'workout_exercises',
        ops: ['upsert', 'delete'],
        key: ['id'],
        owner: ['user_id'],
        unique: [],
        partial: [],
        cascade: [{ column: 'workout_id', parent: 'workouts' }],
      },
      {
        table: 'workout_sets',
        ops: ['upsert', 'delete'],
        key: ['id'],
        owner: ['user_id'],
        unique: [],
        partial: [],
        cascade: [{ column: 'workout_exercise_id', parent: 'workout_exercises' }],
      },
      {
        table: 'workouts',
        ops: ['upsert'],
        key: ['id'],
        owner: ['user_id'],
        unique: [],
        partial: [
          {
            index: 'workouts_active_idx',
            columns: ['user_id'],
            predicate: '(finished_at IS NULL)',
          },
        ],
        cascade: [],
      },
    ]);
  });

  it('refuses an index that is unique while anything else holds', async () => {
    await pg.exec('begin');
    await pg.exec(
      "create unique index late_idx on public.workouts (user_id) where started_at > '2026-01-01Z'",
    );
    await expect(readAllowlist(pg)).rejects.toThrow(/late_idx of workouts is unique/);
    await pg.exec('rollback');
  });

  it('refuses a table whose key has more than one column', async () => {
    await pg.exec(ALLOWLIST_AS(`('devices', array['update'])`));
    await expect(readAllowlist(pg)).rejects.toThrow(/key of 2 columns/);
  });

  it('refuses a table without a column that references auth.users', async () => {
    await pg.exec('create table public.unowned (id uuid primary key)');
    await pg.exec(ALLOWLIST_AS(`('unowned', array['update'])`));
    await expect(readAllowlist(pg)).rejects.toThrow(/unowned has 0 columns/);
  });

  it('refuses a table deleted with a row it does not name by its key', async () => {
    await pg.exec(`create table public.unnamed (
      id uuid primary key,
      user_id uuid not null references auth.users (id),
      exercise_slug text not null,
      foreign key (user_id, exercise_slug)
        references public.archived_exercises (user_id, exercise_slug) on delete cascade
    )`);
    await pg.exec(
      ALLOWLIST_AS(`('unnamed', array['update']), ('archived_exercises', array['upsert'])`),
    );
    await expect(readAllowlist(pg)).rejects.toThrow(/unnamed is deleted with a row of archived/);
  });

  it('refuses an operation RowChange does not have', async () => {
    await pg.exec(ALLOWLIST_AS(`('user_settings', array['merge'])`));
    await expect(readAllowlist(pg)).rejects.toThrow(/unknown operations: merge/);
  });
});
