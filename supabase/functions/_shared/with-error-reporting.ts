// Wraps a function's handler so that no server failure goes unseen: a handler that throws
// answers 500 { error: internal_error } and is reported; any 5xx answer is reported with its
// error code. Deno-free, so supabase/tests exercise it; index.ts wires the Sentry reporter.
import {
  FAILURE_KIND,
  INTERNAL_ERROR,
  SERVER_ERROR_STATUS,
  UNKNOWN_ERROR_CODE,
} from './constants.ts';

export type Failure =
  | { readonly kind: typeof FAILURE_KIND.Exception; readonly error: unknown }
  | {
      readonly kind: typeof FAILURE_KIND.Http5xx;
      readonly status: number;
      readonly code: string;
      readonly message?: string;
    };

/** Sends one failure; resolves when it is sent (or dropped), never rejects. */
export type ReportFailure = (failure: Failure) => Promise<void>;

type Handler = (request: Request) => Promise<Response>;

type ErrorBody = { readonly code: string; readonly message?: string };

const readErrorBody = async (response: Response): Promise<ErrorBody> => {
  try {
    const body: unknown = await response.clone().json();
    if (typeof body !== 'object' || body === null) return { code: UNKNOWN_ERROR_CODE };
    const { error, message } = body as { error?: unknown; message?: unknown };
    const code = typeof error === 'string' ? error : UNKNOWN_ERROR_CODE;
    return typeof message === 'string' ? { code, message } : { code };
  } catch {
    return { code: UNKNOWN_ERROR_CODE }; // a non-JSON body still reports its status
  }
};

const internalError = (): Response =>
  new Response(JSON.stringify({ error: INTERNAL_ERROR }), {
    status: SERVER_ERROR_STATUS,
    headers: { 'Content-Type': 'application/json' },
  });

/** The handler with every throw and every 5xx answer reported before the answer leaves. */
export const withErrorReporting =
  (handler: Handler, report: ReportFailure): Handler =>
  async (request) => {
    let response: Response;
    try {
      response = await handler(request);
    } catch (error) {
      await report({ kind: FAILURE_KIND.Exception, error });
      return internalError();
    }
    if (response.status >= SERVER_ERROR_STATUS) {
      const body = await readErrorBody(response);
      await report({ kind: FAILURE_KIND.Http5xx, status: response.status, ...body });
    }
    return response;
  };
