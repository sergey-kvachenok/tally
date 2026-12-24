import { describe, expect, it } from 'vitest';

import { COMMAND_KIND } from './vocabulary';
import {
  appliedOutcome,
  makeCommand,
  refusedOutcome,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '../testing';
import { ANSWER_ISSUE, checkBatchPreconditions, validateAnswer } from './answer-rules';
import { toSentCommand } from './wire';

// The answers the phone accepts to a batch (answer-rules.ts). Outcomes the schema refuses are
// spelled literally; the rest are sequences of the shared outcome fixtures.

const A = testUuid(201);
const B = testUuid(202);
const C = testUuid(203);
const SENT = [A, B, C];

const answer = (...results: unknown[]) => ({ results });

describe('validateAnswer accepts what the server can answer', () => {
  it.each([
    [
      'every command applied',
      answer(appliedOutcome(0, A), appliedOutcome(1, B), appliedOutcome(2, C)),
      3,
      null,
    ],
    [
      'applied as duplicates',
      answer(appliedOutcome(0, A, true), appliedOutcome(1, B), appliedOutcome(2, C, true)),
      3,
      null,
    ],
    [
      'a prefix, then a rule refusal',
      answer(appliedOutcome(0, A), refusedOutcome(1, B, 'invalid_payload')),
      1,
      1,
    ],
    ['a refusal of the first', answer(refusedOutcome(0, A, 'command_id_reused')), 0, 0],
    [
      'a logged refusal again',
      answer(appliedOutcome(0, A, true), refusedOutcome(1, B, 'invalid_payload', true)),
      1,
      1,
    ],
    [
      'a logged refusal of a second running workout again',
      answer(refusedOutcome(0, A, 'active_workout_exists', true)),
      0,
      0,
    ],
    ['an unknown code', answer(refusedOutcome(0, A, 'a_code_from_a_newer_server')), 0, 0],
    ['the early unreadable command', answer(refusedOutcome(2, null, 'invalid_payload')), 0, 2],
  ])('%s', (_, given, appliedCount, terminalIndex) => {
    const verdict = validateAnswer(SENT, given);
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.applied).toBe(appliedCount);
    expect(verdict.terminal?.index ?? null).toBe(terminalIndex);
  });
});

describe('validateAnswer refuses what the server cannot answer', () => {
  it.each([
    ['not the schema', { outcomes: [] }, ANSWER_ISSUE.Unreadable],
    [
      'a key left out',
      answer({ index: 0, commandId: A, result: 'applied' }),
      ANSWER_ISSUE.Unreadable,
    ],
    [
      'applied with a reason',
      answer({ ...appliedOutcome(0, A), refusalReason: 'x' }),
      ANSWER_ISSUE.Unreadable,
    ],
    [
      'applied without an id',
      answer(appliedOutcome(0, A), { ...appliedOutcome(1, B), commandId: null }),
      ANSWER_ISSUE.Unreadable,
    ],
    [
      'refused without a reason',
      answer({ ...refusedOutcome(0, A, 'x'), refusalReason: '' }),
      ANSWER_ISSUE.Unreadable,
    ],
    ['an extra key', answer({ ...appliedOutcome(0, A), extra: 1 }), ANSWER_ISSUE.Unreadable],
    ['no outcome', answer(), ANSWER_ISSUE.Empty],
    [
      'an applied outcome at another position',
      answer(appliedOutcome(1, B)),
      ANSWER_ISSUE.AppliedOutOfPlace,
    ],
    [
      'an applied outcome with another id',
      answer(appliedOutcome(0, B)),
      ANSWER_ISSUE.AppliedOutOfPlace,
    ],
    [
      'an outcome after a refusal',
      answer(refusedOutcome(0, A, 'invalid_payload'), appliedOutcome(1, B)),
      ANSWER_ISSUE.AfterRefusal,
    ],
    ['commands left unanswered', answer(appliedOutcome(0, A)), ANSWER_ISSUE.Unanswered],
    [
      'a refusal with another id',
      answer(appliedOutcome(0, A), refusedOutcome(1, C, 'invalid_payload')),
      ANSWER_ISSUE.RefusalOutOfPlace,
    ],
    [
      'a refusal out of place',
      answer(appliedOutcome(0, A), refusedOutcome(2, C, 'invalid_payload')),
      ANSWER_ISSUE.RefusalOutOfPlace,
    ],
    [
      'an unread refusal after an applied one',
      answer(appliedOutcome(0, A), refusedOutcome(1, null, 'invalid_payload')),
      ANSWER_ISSUE.UnreadEarly,
    ],
    [
      'an unread refusal of another code',
      answer(refusedOutcome(1, null, 'device_not_registered')),
      ANSWER_ISSUE.UnreadEarly,
    ],
    [
      'an unread refusal as a duplicate',
      answer(refusedOutcome(1, null, 'invalid_payload', true)),
      ANSWER_ISSUE.UnreadEarly,
    ],
    [
      'an unread refusal out of range',
      answer(refusedOutcome(3, null, 'invalid_payload')),
      ANSWER_ISSUE.UnreadEarly,
    ],
    [
      'a duplicate of apply_failed',
      answer(refusedOutcome(0, A, 'apply_failed', true)),
      ANSWER_ISSUE.DuplicateNotLogged,
    ],
  ])('%s', (_, given, issue) => {
    expect(validateAnswer(SENT, given)).toEqual({ ok: false, issue });
  });
});

describe('checkBatchPreconditions', () => {
  const sent = (n: number, clientTs: string) =>
    toSentCommand(
      makeCommand(
        COMMAND_KIND.UpdateSettings,
        { theme: 'night' },
        { commandId: testUuid(n), clientTs },
      ),
      [],
    );

  it('holds for sent commands in clientTs order, ties included', () => {
    expect(
      checkBatchPreconditions([sent(1, TEST_NOW), sent(2, TEST_NOW), sent(3, testIsoAt(1))]).ok,
    ).toBe(true);
  });

  it.each([
    ['an empty batch', [], ANSWER_ISSUE.EmptyBatch],
    [
      'a command without changes',
      [{ ...sent(1, TEST_NOW), changes: undefined }],
      ANSWER_ISSUE.UndecodableCommand,
    ],
    [
      'a clientTs of another form',
      [{ ...sent(1, TEST_NOW), clientTs: '2026-01-05T10:00:00Z' }],
      ANSWER_ISSUE.UndecodableCommand,
    ],
    ['an id twice', [sent(1, TEST_NOW), sent(1, testIsoAt(1))], ANSWER_ISSUE.RepeatedCommandId],
    ['out of clientTs order', [sent(1, testIsoAt(1)), sent(2, TEST_NOW)], ANSWER_ISSUE.OutOfOrder],
  ])('fails for %s', (_, batch, issue) => {
    expect(checkBatchPreconditions(batch)).toEqual({ ok: false, issue });
  });
});
