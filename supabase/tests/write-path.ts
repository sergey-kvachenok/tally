import {
  applyCommandsAnswerSchema,
  checkBatchPreconditions,
  COMMAND_KIND,
  type CommandOutcome,
  type SentCommand,
  validateAnswer,
} from '@tally/shared/commands';
import { TABLE_NAME, type UserSettings } from '@tally/shared/model';
import {
  createMemoryModel,
  makeCommand,
  makeSettings,
  sentCommandOf,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';

import { type Caller, CLIENT_ROLE, type Row, type SchemaDb, SETTINGS_TABLE } from './harness';

export { SETTINGS_TABLE };

// The calls the write-path tests make: an account with its phone and settings, a command as the
// phone sends it (built by the production applier), a batch sent as a client and its answer read
// with the phone's own schema, and the rows a test compares.

/** A batch sent as a client calls it, and a registration. */
export const SEND_SQL = 'select public.apply_commands($1::jsonb) as answer';
export const REGISTER_SQL = 'select public.register_device($1, $2::jsonb) as answer';

/** A clientTs with a tail a cast would round away: a spelling the server must refuse. */
export const ROUNDING_CLIENT_TS = TEST_NOW.replace('Z', '0001Z');

/** The phone's own settings row as a registration sends it, with the fields a test changes. */
export const phoneSettingsRow = (
  userId: string,
  changes: Record<string, unknown> = {},
): Record<string, unknown> => ({ ...makeSettings({ userId }), clientTs: TEST_NOW, ...changes });

export const callerOf = (userId: string): Caller => ({
  role: CLIENT_ROLE.Authenticated,
  userId,
});

/** An account with a registered phone and, unless told otherwise, its settings row. */
export const seedAccount = async (
  db: SchemaDb,
  userId: string,
  { device = TEST_ID.Device, settings = true }: { device?: string; settings?: boolean } = {},
): Promise<void> => {
  await db.admin('insert into auth.users (id) values ($1)', [userId]);
  await db.admin('insert into public.devices (id, user_id) values ($1, $2)', [device, userId]);
  if (settings) {
    await db.insert(SETTINGS_TABLE, { ...phoneSettingsRow(userId), updatedAt: TEST_NOW });
  }
};

/** An UpdateSettings command of `userId` as the phone sends it, its changes from the applier. */
export const settingsCommand = (
  n: number,
  patch: Partial<Omit<UserSettings, 'userId'>>,
  envelope: { clientTs?: string; deviceId?: string; userId?: string } = {},
): SentCommand => {
  const userId = envelope.userId ?? TEST_ID.User;
  const model = createMemoryModel(
    { [TABLE_NAME.UserSettings]: [makeSettings({ userId })] },
    userId,
  );
  const command = makeCommand(COMMAND_KIND.UpdateSettings, patch, {
    commandId: testUuid(n),
    clientTs: envelope.clientTs ?? TEST_NOW,
    deviceId: envelope.deviceId ?? TEST_ID.Device,
  });
  return sentCommandOf(model, command);
};

/**
 * Sends a batch as `caller` and commits, as a request through the Data API does. When the batch
 * meets the phone's preconditions, the answer must pass the shared answer rules the phone settles
 * by (validateAnswer): the SQL's real answers are checked against the one owner of those rules.
 */
export const send = async (
  db: SchemaDb,
  caller: Caller,
  commands: readonly unknown[],
): Promise<readonly CommandOutcome[]> => {
  const [row] = await db.commitAs(caller, SEND_SQL, [JSON.stringify(commands)]);
  const { results } = applyCommandsAnswerSchema.parse(row?.answer);
  const batch = checkBatchPreconditions(commands);
  if (batch.ok) {
    const verdict = validateAnswer(
      batch.commands.map((command) => command.commandId),
      row?.answer,
    );
    if (!verdict.ok) throw new Error(`an answer the shared rules refuse: ${verdict.issue}`);
  }
  return results;
};

/** The account's settings row with its row version (xmin): a write gives it a new one. */
export const settingsRow = async (db: SchemaDb, userId: string): Promise<Row | undefined> =>
  (
    await db.admin(`select *, xmin::text as version from ${SETTINGS_TABLE} where user_id = $1`, [
      userId,
    ])
  )[0];

/** The account's log: command id and refusal reason, in command id order. */
export const logOf = async (db: SchemaDb, userId: string): Promise<Row[]> =>
  db.admin(
    `select command_id, refusal_reason from public.command_log
     where user_id = $1 order by command_id`,
    [userId],
  );
