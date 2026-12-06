// Runs the same commands through the shared appliers (an in-memory model) and through SQL
// apply_commands, so tests compare refusals and resulting rows of both sides.
import {
  applyCommand,
  type Command,
  type CommandEnvelope,
  type CommandEnvelopeFields,
  type RefusalReason,
  ROW_CHANGE_OP,
  type RowChange,
} from '@tally/shared/commands';
import { TABLE_NAME, type TableName, type WorkoutExercise } from '@tally/shared/model';
import {
  createMemoryModel,
  fixedClock,
  makeSettings,
  makeUserExercise,
  type MemoryModel,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';

import { insertCamelRow } from './domain-projection';
import { insertDevice } from './fixtures';
import type { CommandResult, SchemaDb } from './harness';

export const CLOCK = fixedClock();

/** Envelope of step n: commandId testUuid(n), clientTs n seconds after TEST_NOW. */
export const at = (n: number): Partial<CommandEnvelopeFields> => ({
  commandId: testUuid(n),
  clientTs: testIsoAt(n),
});

export type Account = {
  userId: string;
  deviceIds: readonly string[];
  exerciseId: string;
  /** Shared catalog exercises the memory models know (the server's catalog rows). */
  catalogIds?: readonly string[];
};

/** A memory model of the account as addAccount leaves it: settings and its exercise. */
export const accountTwin = ({ userId, exerciseId, catalogIds = [] }: Account): MemoryModel =>
  createMemoryModel(
    {
      user_settings: [makeSettings({ userId })],
      user_exercises: [makeUserExercise({ id: exerciseId, userId })],
    },
    userId,
    catalogIds,
  );

/** The same row on both sides, written directly (fixtures, not commands). */
const seedRow = async (
  db: SchemaDb,
  model: MemoryModel,
  table: TableName,
  row: Readonly<Record<string, unknown>> & { readonly id: string; readonly clientTs: string },
): Promise<void> => {
  const { id, clientTs } = row;
  model.commit([{ table, op: ROW_CHANGE_OP.Upsert, id, row, clientTs } as RowChange]);
  await insertCamelRow(db, table, row);
};

/** A signed-in user with registered devices and one exercise; its memory twin. */
export const addAccount = async (db: SchemaDb, account: Account): Promise<MemoryModel> => {
  const { userId, deviceIds, exerciseId } = account;
  await db.createUser(userId);
  for (const deviceId of deviceIds) await insertDevice(db, userId, deviceId);
  await insertCamelRow(db, TABLE_NAME.UserExercises, makeUserExercise({ id: exerciseId, userId }));
  return accountTwin(account);
};

/** A card on both sides without AddExercise (a fixture for the set suites). */
export const seedCard = (db: SchemaDb, model: MemoryModel, card: WorkoutExercise): Promise<void> =>
  seedRow(db, model, TABLE_NAME.WorkoutExercises, card);

/** applyCommand + commit for any envelope (typed or deliberately malformed). */
export const executeInMemory = (
  model: MemoryModel,
  command: Command | CommandEnvelope,
): RefusalReason | null => {
  const result = applyCommand(model, command, CLOCK);
  if (!result.ok) return result.refusal;
  model.commit(result.changes);
  return null;
};

export type Outcome = { memory: RefusalReason | null; server: CommandResult };

/** One command through both sides; the server gets it as a batch of one. */
export const runBoth = async (
  db: SchemaDb,
  model: MemoryModel,
  command: Command | CommandEnvelope,
): Promise<Outcome> => {
  const memory = executeInMemory(model, command);
  const [server] = (await db.applyCommands(model.userId, [command])).results;
  if (server === undefined) throw new Error('a batch of one must answer one result');
  return { memory, server };
};

/** The server's refusal of a result, null when applied. */
export const serverRefusal = (result: CommandResult): string | null => result.refusalReason ?? null;
