import { COMMAND_KIND } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createApplyCommandsTransport, TRANSPORT_FAILURE } from './apply-commands-transport';
import { classifyOutcome, OUTCOME_CLASS } from './outcome-class';
import { REQUEST_TIMEOUT_ERROR, withRequestTimeout } from './request-timeout';
import { manualTimers, settle } from './testing/fakes';
import { hangingClient } from './testing/hanging-client';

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

  it('a gateway call that never answers settles as a retryable failure', async () => {
    const { gateway, timers } = hangingClient();
    const send = createApplyCommandsTransport((name, body) => gateway.invoke(name, body));
    const sent = send([]);
    const selected = gateway.selectByIds(TABLE_NAME.Sets, [TEST_ID.Set]);
    await settle();
    timers.runNext();
    timers.runNext();
    const response = await sent;
    expect(response).toMatchObject({ ok: false, failure: TRANSPORT_FAILURE.Network });
    expect(classifyOutcome(response, TEST_ID.Command, COMMAND_KIND.UpdateSettings)).toBe(
      OUTCOME_CLASS.Retry,
    );
    expect(await selected).toMatchObject({ ok: false });
  });
});
