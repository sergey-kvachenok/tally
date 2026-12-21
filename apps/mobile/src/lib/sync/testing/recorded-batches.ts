import type { SentCommand } from '@tally/shared/commands';

import { CLIENT_RPC } from '../client-rpc.generated';

// Tests only: what a recorded request to the server carried, read by the names the phone's sender
// builds it with (the generated module of the client functions).

/** A recorded call of a server function: its name, and its named arguments as they arrived. */
type RecordedCall = { readonly rpc: string | null; readonly args: unknown };

const { name: APPLY, args: ARGS } = CLIENT_RPC.ApplyCommands;

/** The commands of a recorded batch, in the order sent. */
export const commandsOf = (batch: RecordedCall): readonly SentCommand[] =>
  (batch.args as Record<keyof typeof ARGS, readonly SentCommand[]>)[ARGS.commands];

/** The calls that sent a batch, in order. */
export const batchesOf = <Call extends RecordedCall>(calls: readonly Call[]): readonly Call[] =>
  calls.filter((call) => call.rpc === APPLY);

/** The ids of every command sent, in the order sent; a repeat is there again. */
export const sentIds = (calls: readonly RecordedCall[]): readonly string[] =>
  batchesOf(calls).flatMap((batch) => commandsOf(batch).map((command) => command.commandId));
