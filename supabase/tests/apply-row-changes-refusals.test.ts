// apply_row_changes (0051): the settings and ui_events rules, what it refuses (tables, ops,
// columns, shapes, another account's ids), the dispatcher's envelope with `changes` and the
// idempotency of command_log for this path.
import { type Command, deleteRow, updateRow, upsertRow } from '@tally/shared/commands';
import { TABLE_NAME, UI_EVENT_KIND } from '@tally/shared/model';
import { TEST_ID, makeUserExercise, makeWorkout, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addAccount, serverRefusal } from './command-pair';
import { T0, insertWorkout } from './fixtures';
import { type Row, SchemaDb } from './harness';
import { sendChanges, stepCommand, withChanges } from './row-changes';

const T = TABLE_NAME;
const A = TEST_ID.User;
const B = TEST_ID.OtherUser;
const W = TEST_ID.Workout;
const W_B = testUuid(140);
const SET = testUuid(141);
const EVENT = testUuid(142);

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await addAccount(db, { userId: A, deviceIds: [TEST_ID.Device], exerciseId: TEST_ID.Exercise });
  await addAccount(db, { userId: B, deviceIds: [testUuid(5)], exerciseId: testUuid(31) });
  await insertWorkout(db, B, { id: W_B, startedAt: T0 });
  await sendChanges(db, A, 1, (c) => [upsertRow(T.Workouts, makeWorkout(), c)]);
});
afterAll(() => db.close());

type Build = (command: Command) => unknown;
const send = (n: number, ...builds: Build[]) =>
  sendChanges(db, A, n, (c) => builds.map((build) => build(c)));

const rowOf = async (table: string, id: string, key = 'id'): Promise<Row | undefined> =>
  (await db.admin(`select * from public.${table} where ${key} = $1`, [id]))[0];

describe('apply_row_changes: settings and ui events', () => {
  it('settings take an update and an upsert of the caller row', async () => {
    expect(await send(2, (c) => updateRow(T.UserSettings, A, { soundEnabled: false }, c))).toBe(
      null,
    );
    const row = { userId: A, displayUnit: 'lb', theme: 'night' };
    const upsert: Build = (c) => ({
      table: T.UserSettings,
      op: 'upsert',
      id: A,
      row,
      clientTs: c.clientTs,
    });
    expect(await send(3, upsert)).toBeNull();
    const settings = await rowOf(T.UserSettings, A, 'user_id');
    expect([settings?.display_unit, settings?.theme, settings?.sound_enabled]).toEqual([
      'lb',
      'night',
      false,
    ]);
  });

  it('a ui event is inserted once with the sending device, never updated', async () => {
    const event = {
      id: EVENT,
      userId: A,
      deviceId: testUuid(150),
      kind: UI_EVENT_KIND.Tap,
      screen: 'today',
      element: null,
      occurredAt: testIsoAt(4),
    };
    expect(await send(4, (c) => upsertRow(T.UiEvents, event, c))).toBeNull();
    expect(await send(5, (c) => upsertRow(T.UiEvents, { ...event, screen: 'history' }, c))).toBe(
      null,
    );
    const row = await rowOf(T.UiEvents, EVENT);
    expect([row?.device_id, row?.screen]).toEqual([TEST_ID.Device, 'today']);
  });
});

const workoutUpsert = (c: Command) => upsertRow(T.Workouts, makeWorkout(), c);
const withField =
  (field: string, value: unknown): Build =>
  (c) => ({
    ...workoutUpsert(c),
    row: { ...makeWorkout(), [field]: value },
  });

describe('apply_row_changes: invalid_payload', () => {
  it.each<[string, Build]>([
    ['a change that is not an object', () => 'workouts'],
    ['a table not listed', (c) => ({ ...workoutUpsert(c), table: 'templates' })],
    ['a phone-only table', (c) => ({ ...workoutUpsert(c), table: T.WorkoutDrafts })],
    ['an unknown op', (c) => ({ ...workoutUpsert(c), op: 'replace' })],
    ['a settings delete', (c) => deleteRow(T.UserSettings, A, c)],
    ['another user settings', (c) => updateRow(T.UserSettings, B, { soundEnabled: false }, c)],
    ['a ui event update', (c) => updateRow(T.UiEvents, EVENT, { screen: 'x' }, c)],
    ['a ui event delete', (c) => deleteRow(T.UiEvents, EVENT, c)],
    ['an unknown column', withField('colour', 'red')],
    ['a snake_case key', withField('display_unit', 'kg')],
    ['a row id other than the change id', withField('id', testUuid(171))],
    ['an id that is not a uuid', (c) => ({ ...workoutUpsert(c), id: 'w' })],
    ['a clientTs other than the command one', (c) => ({ ...workoutUpsert(c), clientTs: T0 })],
    ['an upsert without its row', (c) => ({ ...deleteRow(T.Workouts, W, c), op: 'upsert' })],
    ['an unknown key', (c) => ({ ...workoutUpsert(c), extra: 1 })],
    ['more decimals than stored', (c) => updateRow(T.Sets, SET, { weightKg: 100.255 }, c)],
    [
      'a decimal as a string',
      (c) => ({ ...updateRow(T.Sets, SET, {}, c), patch: { weightKg: '100' } }),
    ],
    ['a value the column cannot hold', (c) => updateRow(T.Workouts, W, { defaultRestSec: 0 }, c)],
  ])('%s', async (_, build) => {
    expect(await send(10, build)).toBe('invalid_payload');
    const logged = await db.admin(
      `select refusal_reason, payload ? 'changes' as stored from public.command_log
       where command_id = $1`,
      [stepCommand(10).commandId],
    );
    expect(logged).toEqual([{ refusal_reason: 'invalid_payload', stored: true }]);
    await db.admin('delete from public.command_log where command_id = $1', [
      stepCommand(10).commandId,
    ]);
  });

  it('changes that are not a list', async () => {
    const { results } = await db.applyCommands(A, [{ ...stepCommand(11), changes: {} }]);
    expect(results[0]?.refusalReason).toBe('invalid_payload');
  });
});

describe('apply_row_changes: another account', () => {
  it.each<[string, Build]>([
    ['an upsert', (c) => upsertRow(T.Workouts, makeWorkout({ id: W_B }), c)],
    ['an update', (c) => updateRow(T.Workouts, W_B, { displayUnit: 'lb' }, c)],
    ['a delete', (c) => deleteRow(T.Workouts, W_B, c)],
  ])('%s of its row is refused and leaves it as it was', async (_, build) => {
    expect(await send(20, build)).toBe('invalid_payload');
    const row = await rowOf(T.Workouts, W_B);
    expect([row?.user_id, row?.display_unit]).toEqual([B, 'kg']);
    await db.admin('delete from public.command_log where command_id = $1', [
      stepCommand(20).commandId,
    ]);
  });

  it('the owner is the caller whatever the row says', async () => {
    const own = makeUserExercise({ id: testUuid(143), userId: B });
    expect(await send(21, (c) => upsertRow(T.UserExercises, own, c))).toBeNull();
    expect((await rowOf(T.UserExercises, own.id))?.user_id).toBe(A);
  });
});

describe('apply_row_changes: envelope and idempotency', () => {
  it.each([
    ['a kind without a SQL applier applies', 'HideExercise', undefined],
    ['a kind that is not a PascalCase name is invalid_payload', 'log set', 'invalid_payload'],
  ])('the kind is audit only: %s', async (_, kind, refusal) => {
    const command = stepCommand(30);
    const changes = [updateRow(T.UserSettings, A, { vibrationEnabled: false }, command)];
    const [result] = (await db.applyCommands(A, [{ ...withChanges(command, changes), kind }]))
      .results;
    expect(result?.refusalReason).toBe(refusal);
    await db.admin('delete from public.command_log where command_id = $1', [command.commandId]);
  });

  it('an unknown envelope key next to changes is invalid_payload', async () => {
    const extra = { ...withChanges(stepCommand(31), []), extra: 1 };
    expect((await db.applyCommands(A, [extra])).results[0]?.refusalReason).toBe('invalid_payload');
  });

  it('a replay is a duplicate; changes are stored but not compared', async () => {
    const command = stepCommand(32);
    const sound = (soundEnabled: boolean) => [
      withChanges(command, [updateRow(T.UserSettings, A, { soundEnabled }, command)]),
    ];
    expect((await db.applyCommands(A, sound(true))).results[0]?.result).toBe('applied');
    for (const replay of [sound(true), sound(false)]) {
      expect((await db.applyCommands(A, replay)).results[0]?.duplicate).toBe(true);
    }
    expect((await rowOf(T.UserSettings, A, 'user_id'))?.sound_enabled).toBe(true);
    const reused = { ...sound(true)[0], payload: { soundEnabled: true } };
    const [answer] = (await db.applyCommands(A, [reused])).results;
    expect(answer && serverRefusal(answer)).toBe('command_id_reused');
  });
});
