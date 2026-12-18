import { describe, expect, it } from 'vitest';

import { REQUEST_TIMEOUT_ERROR, withRequestTimeout } from './request-timeout';
import { manualTimers } from './testing/manual-timers';

// A request that never gets an answer settles after REQUEST_TIMEOUT_MS as a failed request,
// never an empty answer; one whose signal is already aborted never reaches fetch. What an RPC
// makes of these through the real client: server-call.test.ts.

describe('request timeout', () => {
  it('aborts a request that never answers and clears the timer of one that does', async () => {
    const timers = manualTimers();
    const signals: AbortSignal[] = [];
    const never = withRequestTimeout((_input, init) => {
      if (init?.signal) signals.push(init.signal);
      return new Promise<Response>(() => undefined);
    }, timers);
    const pending = never('http://localhost/x');
    timers.runNext();
    await expect(pending).rejects.toMatchObject({ name: REQUEST_TIMEOUT_ERROR });
    expect(signals.map((s) => s.aborted)).toEqual([true]);
    const answered = withRequestTimeout(() => Promise.resolve(new Response('ok')), timers);
    await answered('http://localhost/y');
    expect(timers.pending()).toEqual([]);
  });

  it('hands on the whole answer: status, headers and a UTF-8 body; no body for 204', async () => {
    const timers = manualTimers();
    const answer = (status: number, body: string | null) => () =>
      Promise.resolve(new Response(body, { status, headers: { 'content-range': '0-0/1' } }));
    const json = await withRequestTimeout(answer(200, '[{"name":"Жим лёжа"}]'), timers)('x');
    expect(json.status).toBe(200);
    expect(json.headers.get('content-range')).toBe('0-0/1');
    expect(await json.json()).toEqual([{ name: 'Жим лёжа' }]);
    const empty = await withRequestTimeout(answer(204, null), timers)('x');
    expect([empty.status, empty.ok, await empty.text()]).toEqual([204, true, '']);
    expect(timers.pending()).toEqual([]);
  });

  it('never hands a request whose signal is already aborted to fetch', async () => {
    const timers = manualTimers();
    let fetched = 0;
    const counted = withRequestTimeout(() => {
      fetched += 1;
      return Promise.resolve(new Response('ok'));
    }, timers);
    const aborted = new AbortController();
    aborted.abort(new Error('the caller gave up'));
    await expect(counted('http://localhost/x', { signal: aborted.signal })).rejects.toThrow(
      'the caller gave up',
    );
    expect(fetched).toBe(0);
    expect(timers.pending()).toEqual([]);
  });
});
