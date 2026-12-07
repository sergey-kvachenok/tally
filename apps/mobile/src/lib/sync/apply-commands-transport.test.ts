import { COMMAND_KIND } from '@tally/shared/commands';
import { makeCommand, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createApplyCommandsTransport, TRANSPORT_FAILURE } from './apply-commands-transport';
import { APPLY_COMMANDS_FUNCTION } from './constants';
import { networkError } from './testing/fakes';

const command = makeCommand(COMMAND_KIND.DiscardWorkout, { workoutId: TEST_ID.Workout });

describe('apply_commands transport', () => {
  it('posts { commands } to the function and reads the results', async () => {
    const calls: unknown[] = [];
    const send = createApplyCommandsTransport((name, body) => {
      calls.push([name, body]);
      return Promise.resolve({
        data: { results: [{ commandId: command.commandId, result: 'applied' }] },
        error: null,
      });
    });
    const result = await send([command]);
    expect(calls).toEqual([[APPLY_COMMANDS_FUNCTION, { commands: [command] }]]);
    expect(result).toEqual({
      ok: true,
      outcomes: [{ commandId: command.commandId, result: 'applied' }],
    });
  });

  it('classifies a fetch failure as network and an error status as rejected', async () => {
    const offline = createApplyCommandsTransport(() =>
      Promise.resolve({ data: null, error: networkError() }),
    );
    const rejected = createApplyCommandsTransport(() =>
      Promise.resolve({
        data: null,
        error: Object.assign(new Error('401'), { name: 'FunctionsHttpError' }),
      }),
    );
    expect(await offline([command])).toMatchObject({
      ok: false,
      failure: TRANSPORT_FAILURE.Network,
    });
    expect(await rejected([command])).toMatchObject({
      ok: false,
      failure: TRANSPORT_FAILURE.Rejected,
    });
  });

  it('keeps the status of a rejected answer (413 halves the next batch)', async () => {
    const tooLarge = createApplyCommandsTransport(() =>
      Promise.resolve({
        data: null,
        error: Object.assign(new Error('413'), {
          name: 'FunctionsHttpError',
          context: { status: 413 },
        }),
      }),
    );
    expect(await tooLarge([command])).toMatchObject({
      ok: false,
      failure: TRANSPORT_FAILURE.Rejected,
      status: 413,
    });
  });

  it('reports an unreadable body and settles when invoke throws', async () => {
    const malformed = createApplyCommandsTransport(() =>
      Promise.resolve({ data: { result: 'ok' }, error: null }),
    );
    const throwing = createApplyCommandsTransport(() =>
      Promise.reject(new TypeError('fetch failed')),
    );
    expect(await malformed([command])).toMatchObject({
      ok: false,
      failure: TRANSPORT_FAILURE.Malformed,
    });
    expect(await throwing([command])).toMatchObject({
      ok: false,
      failure: TRANSPORT_FAILURE.Network,
    });
  });
});
