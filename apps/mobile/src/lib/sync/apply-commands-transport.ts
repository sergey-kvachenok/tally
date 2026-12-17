import type { Command } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { z } from 'zod';

import { APPLY_COMMANDS_FUNCTION } from './constants';
import { REQUEST_TIMEOUT_ERROR, withinDeadline } from './request-timeout';
import type { Timers } from '../runtime/system-timers';

// The wire contract with the apply_commands Edge Function, in one place: request
// `{ commands }`, response `{ results: [{ commandId, result, refusalReason?, duplicate? }] }`.
// If the server shape changes, this file is the only one to adjust.

const commandOutcomeSchema = z.object({
  commandId: z.string().nullable(),
  result: z.enum(COMMAND_RESULT),
  refusalReason: z.string().nullish(),
  duplicate: z.boolean().nullish(),
});
export type CommandOutcome = z.infer<typeof commandOutcomeSchema>;

const applyCommandsResponseSchema = z.object({ results: z.array(commandOutcomeSchema) });

export const TRANSPORT_FAILURE = {
  /** No network or the request did not complete: retry later. */
  Network: 'network',
  /** The function answered an error status (auth, server error): retry with backoff. */
  Rejected: 'rejected',
  /** The function answered a body this client cannot read: a contract break, reported. */
  Malformed: 'malformed',
} as const;
export type TransportFailure = (typeof TRANSPORT_FAILURE)[keyof typeof TRANSPORT_FAILURE];

export type TransportResult =
  | { readonly ok: true; readonly outcomes: readonly CommandOutcome[] }
  | {
      readonly ok: false;
      readonly failure: TransportFailure;
      readonly detail: string;
      /** The HTTP status of a Rejected answer, when the function sent one. */
      readonly status?: number;
    };

export type SendCommands = (commands: readonly Command[]) => Promise<TransportResult>;

/** supabase.functions.invoke narrowed to what the transport needs (mocked in tests). */
export type InvokeFunction = (
  name: string,
  body: unknown,
) => Promise<{ readonly data: unknown; readonly error: unknown }>;

/** A fetch that failed, or a call with no answer within its deadline (request-timeout.ts). */
const NETWORK_ERROR_NAMES: ReadonlySet<string> = new Set([
  'FunctionsFetchError',
  'TypeError',
  REQUEST_TIMEOUT_ERROR,
]);

/** The status of a FunctionsHttpError (its `context` is the Response), if any. */
const statusOf = (error: unknown): number | undefined => {
  const context = (error as { context?: { status?: unknown } } | null)?.context;
  return typeof context?.status === 'number' ? context.status : undefined;
};

const failureOf = (error: unknown): TransportResult => {
  const name = error instanceof Error ? error.name : '';
  const detail = error instanceof Error ? error.message : String(error);
  if (NETWORK_ERROR_NAMES.has(name))
    return { ok: false, failure: TRANSPORT_FAILURE.Network, detail };
  const status = statusOf(error);
  return status === undefined
    ? { ok: false, failure: TRANSPORT_FAILURE.Rejected, detail }
    : { ok: false, failure: TRANSPORT_FAILURE.Rejected, detail, status };
};

/** The send of a batch; it settles within the request deadline even if `invoke` never does. */
export const createApplyCommandsTransport =
  (invoke: InvokeFunction, timers: Timers): SendCommands =>
  async (commands) => {
    try {
      const { data, error } = await withinDeadline(
        () => invoke(APPLY_COMMANDS_FUNCTION, { commands }),
        timers,
      );
      if (error) return failureOf(error);
      const parsed = applyCommandsResponseSchema.safeParse(data);
      return parsed.success
        ? { ok: true, outcomes: parsed.data.results }
        : { ok: false, failure: TRANSPORT_FAILURE.Malformed, detail: parsed.error.message };
    } catch (error) {
      return failureOf(error);
    }
  };
