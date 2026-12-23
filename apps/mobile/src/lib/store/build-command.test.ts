import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { fixedClock, TEST_ID, testIsoAt } from '@tally/shared/testing';
import { expect, it } from 'vitest';

import { buildCommand } from './build-command';

it('a payload gets the wall clock’s time also when the clientTs is a later one', () => {
  const times: string[] = [];
  const parsed = buildCommand(
    {
      clock: fixedClock(testIsoAt(5)),
      newId: () => TEST_ID.Command,
      deviceId: TEST_ID.Device,
      clientTsAt: () => testIsoAt(10),
    },
    {
      kind: COMMAND_KIND.UpdateSettings,
      source: COMMAND_SOURCE.Ui,
      payload: ({ now }) => {
        times.push(now);
        return { theme: 'night' };
      },
    },
  );
  expect(times).toEqual(['2026-01-05T10:00:05.000Z']);
  expect(parsed.ok && parsed.command.clientTs).toBe('2026-01-05T10:00:10.000Z');
});
