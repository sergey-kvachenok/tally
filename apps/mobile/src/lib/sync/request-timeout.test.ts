import { COMMAND_KIND } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createApplyCommandsTransport, TRANSPORT_FAILURE } from './apply-commands-transport';
import { classifyOutcome, OUTCOME_CLASS } from './outcome-class';
import { REQUEST_TIMEOUT_ERROR, withRequestTimeout } from './request-timeout';
import { manualTimers, settle } from './testing/fakes';
import { DEAD_LINK, hangingClient } from './testing/hanging-client';

// A request that never gets an answer settles after REQUEST_TIMEOUT_MS as a failed request:
// the Edge Function call is a network failure (Retry), a select fails, nothing is empty.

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

  it.each(Object.values(DEAD_LINK))(
    'a gateway call on a dead link (%s) settles as a retryable failure',
    async (link) => {
      const { gateway, timers } = hangingClient(link);
      const send = createApplyCommandsTransport((name, body) => gateway.invoke(name, body));
      const sent = send([]);
      const selected = gateway.selectByIds(TABLE_NAME.UserSettings, [TEST_ID.User]);
      await settle();
      timers.runNext();
      timers.runNext();
      const response = await sent;
      expect(response).toMatchObject({ ok: false, failure: TRANSPORT_FAILURE.Network });
      expect(classifyOutcome(response, TEST_ID.Command, COMMAND_KIND.UpdateSettings)).toBe(
        OUTCOME_CLASS.Retry,
      );
      expect(await selected).toMatchObject({ ok: false });
    },
  );
});
