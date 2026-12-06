// The request -> RPC -> response logic of the apply_commands Edge Function, free of Deno so
// the Node workspace type-checks and tests it. Authorization is RLS + auth.uid() inside SQL;
// this file only checks the request shape and never decides anything about the data.
import {
  BEARER_PREFIX,
  FUNCTION_ERROR,
  HTTP_STATUS,
  MAX_BODY_BYTES,
  MAX_COMMANDS_PER_BATCH,
  SQLSTATE_INSUFFICIENT_PRIVILEGE,
} from './constants.ts';

export type RpcError = { readonly message: string; readonly code?: string };
export type RpcAnswer = { readonly data: unknown; readonly error: RpcError | null };

/** Calls SQL apply_commands with the caller's Authorization header (anon key, no service role). */
export type ApplyRpc = (authorization: string, commands: readonly unknown[]) => Promise<RpcAnswer>;

type FunctionError = (typeof FUNCTION_ERROR)[keyof typeof FUNCTION_ERROR];

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The error-shaped answer: { error, message? }. */
export const errorResponse = (status: number, error: FunctionError, message?: string): Response =>
  json(status, message === undefined ? { error } : { error, message });

const hasCommands = (body: unknown): body is { commands: unknown[] } =>
  typeof body === 'object' &&
  body !== null &&
  Array.isArray((body as { commands?: unknown }).commands);

/** The body's commands, or the error answer for an oversized or malformed body. */
const readCommands = async (request: Request): Promise<unknown[] | Response> => {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return errorResponse(HTTP_STATUS.PayloadTooLarge, FUNCTION_ERROR.BodyTooLarge);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return errorResponse(HTTP_STATUS.BadRequest, FUNCTION_ERROR.InvalidBody);
  }
  if (!hasCommands(body)) return errorResponse(HTTP_STATUS.BadRequest, FUNCTION_ERROR.InvalidBody);
  if (body.commands.length > MAX_COMMANDS_PER_BATCH) {
    return errorResponse(HTTP_STATUS.PayloadTooLarge, FUNCTION_ERROR.TooManyCommands);
  }
  return body.commands;
};

const rpcFailure = (error: RpcError): Response =>
  error.code === SQLSTATE_INSUFFICIENT_PRIVILEGE
    ? errorResponse(HTTP_STATUS.Forbidden, FUNCTION_ERROR.Forbidden, error.message)
    : errorResponse(HTTP_STATUS.BadGateway, FUNCTION_ERROR.RpcFailed, error.message);

/** POST { commands: [...] } -> 200 { results: [...] } from SQL, or an error-shaped answer. */
export const handleApplyCommands = async (request: Request, rpc: ApplyRpc): Promise<Response> => {
  if (request.method !== 'POST') {
    return errorResponse(HTTP_STATUS.MethodNotAllowed, FUNCTION_ERROR.MethodNotAllowed);
  }
  const authorization = request.headers.get('Authorization');
  if (authorization?.startsWith(BEARER_PREFIX) !== true) {
    return errorResponse(HTTP_STATUS.Unauthorized, FUNCTION_ERROR.MissingAuthorization);
  }
  const commands = await readCommands(request);
  if (commands instanceof Response) return commands;
  try {
    const { data, error } = await rpc(authorization, commands);
    return error === null ? json(HTTP_STATUS.Ok, data) : rpcFailure(error);
  } catch (thrown) {
    const message = thrown instanceof Error ? thrown.message : String(thrown);
    return errorResponse(HTTP_STATUS.BadGateway, FUNCTION_ERROR.RpcFailed, message);
  }
};
