// The Edge Functions' failure wrapper: throws and 5xx answers are reported (Sentry in the
// deployed function), everything else passes through untouched and unreported.
import { describe, expect, it } from 'vitest';

import { FAILURE_KIND, INTERNAL_ERROR } from '../functions/_shared/constants.ts';
import { type Failure, withErrorReporting } from '../functions/_shared/with-error-reporting.ts';

const REQUEST = new Request('https://example.test/functions/v1/apply_commands', { method: 'POST' });

const answer = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const run = async (handler: (request: Request) => Promise<Response>) => {
  const reported: Failure[] = [];
  const response = await withErrorReporting(handler, (failure) => {
    reported.push(failure);
    return Promise.resolve();
  })(REQUEST);
  return { response, reported };
};

describe('withErrorReporting', () => {
  it('passes 2xx and 4xx answers through without a report', async () => {
    for (const status of [200, 400, 403, 413]) {
      const { response, reported } = await run(() => Promise.resolve(answer(status, {})));
      expect(response.status).toBe(status);
      expect(reported).toEqual([]);
    }
  });

  it('reports a 5xx answer with its error code and message, and still returns it', async () => {
    const { response, reported } = await run(() =>
      Promise.resolve(answer(502, { error: 'rpc_failed', message: 'connection reset' })),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'rpc_failed', message: 'connection reset' });
    expect(reported).toEqual([
      { kind: FAILURE_KIND.Http5xx, status: 502, code: 'rpc_failed', message: 'connection reset' },
    ]);
  });

  it('reports a 5xx answer without a JSON body as unknown', async () => {
    const { reported } = await run(() => Promise.resolve(new Response('down', { status: 503 })));
    expect(reported).toEqual([{ kind: FAILURE_KIND.Http5xx, status: 503, code: 'unknown' }]);
  });

  it('turns a throw into 500 internal_error and reports the error', async () => {
    const boom = new Error('boom');
    const { response, reported } = await run(() => Promise.reject(boom));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: INTERNAL_ERROR });
    expect(reported).toEqual([{ kind: FAILURE_KIND.Exception, error: boom }]);
  });
});
