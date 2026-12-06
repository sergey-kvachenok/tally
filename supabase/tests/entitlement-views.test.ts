import { FEATURE } from '@tally/shared/model';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';
import { USER_A, USER_B } from './fixtures';

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await db.createUser(USER_A, 'anonymous');
  await db.createUser(USER_B, 'google');
  await db.admin(
    `insert into public.entitlements (user_id, feature_key, valid_until, source) values
       ($1, 'core', null, 'trial'),
       ($1, 'voice', '2026-01-10T00:00:00Z', 'trial'),
       ($1, 'voice', '2026-02-10T00:00:00Z', 'subscription'),
       ($2, 'export', null, 'trial')`,
    [USER_A, USER_B],
  );
});
afterAll(() => db.close());

describe('v_user_entitlements', () => {
  it('lists the latest right per feature of the caller only', async () => {
    const rows = await db.as<{ feature_key: string; source: string }>(
      USER_A,
      'select feature_key, source from public.v_user_entitlements order by feature_key',
    );
    expect(rows).toEqual([
      { feature_key: FEATURE.Core, source: 'trial' },
      { feature_key: FEATURE.Voice, source: 'subscription' },
    ]);
  });
});

describe('v_admin_user_summary', () => {
  it('is empty for a regular user and complete for an administrator', async () => {
    expect(await db.as(USER_A, 'select * from public.v_admin_user_summary')).toHaveLength(0);
    await db.admin('insert into public.admin_users (user_id) values ($1)', [USER_B]);
    const rows = await db.as<{ user_id: string; sign_in_methods: string; features: string }>(
      USER_B,
      'select user_id, sign_in_methods, features from public.v_admin_user_summary order by user_id',
    );
    expect(rows).toEqual([
      { user_id: USER_A, sign_in_methods: 'anonymous', features: 'core,voice' },
      { user_id: USER_B, sign_in_methods: 'google', features: 'export' },
    ]);
  });
});
