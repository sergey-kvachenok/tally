// Runs the same commands through the shared appliers (an in-memory model) and through SQL
// apply_commands, so tests compare refusals and resulting rows of both sides.
import {
  applyCommand,
  type Command,
  type CommandEnvelope,
  type CommandEnvelopeFields,
  type RefusalReason,
  ROW_CHANGE_OP,
} from '@tally/shared/commands';
import { EXERCISE_TYPE, TABLE_NAME, type WorkoutExercise } from '@tally/shared/model';
import {
  createMemoryModel,
  fixedClock,
  makeSettings,
  type MemoryModel,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';

import { insertCamelRow } from './domain-projection';
import { insertDevice, insertExercise } from './fixtures';
import type { CommandResult, SchemaDb } from './harness';

export const CLOCK = fixedClock();

/** Envelope of step n: commandId testUuid(n), clientTs n seconds after TEST_NOW. */
export const at = (n: number): Partial<CommandEnvelopeFields> => ({
  commandId: testUuid(n),
  clientTs: testIsoAt(n),
});

export type Account = { userId: string; deviceIds: readonly string[]; exerciseId: string };

/** A signed-in user with registered devices and one exercise; its memory twin. */
export const addAccount = async (db: SchemaDb, account: Account): Promise<MemoryModel> => {
  const { userId, deviceIds, exerciseId } = account;
  await db.createUser(userId);
  for (const deviceId of deviceIds) await insertDevice(db, userId, deviceId);
  await insertExercise(db, userId, { id: exerciseId, type: EXERCISE_TYPE.WeightReps });
  return createMemoryModel({ user_settings: [makeSettings({ userId })] }, userId);
};

/** A card on both sides (AddExercise arrives in S3). */
export const seedCard = async (
  db: SchemaDb,
  model: MemoryModel,
  card: WorkoutExercise,
): Promise<void> => {
  const { id, clientTs } = card;
  model.commit([
    { table: TABLE_NAME.WorkoutExercises, op: ROW_CHANGE_OP.Upsert, id, row: card, clientTs },
  ]);
  await insertCamelRow(db, TABLE_NAME.WorkoutExercises, card);
};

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
