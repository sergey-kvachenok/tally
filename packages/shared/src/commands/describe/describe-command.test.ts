import { describe, expect, it } from 'vitest';

import { formatMessage } from '../../i18n/format';
import { createMemoryModel, makeCommand, makeSettings, TEST_ENVELOPE } from '../../testing';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { describeCommand } from './describe-command';

const model = createMemoryModel({ user_settings: [makeSettings()] });

describe('describeCommand', () => {
  it('describes UpdateSettings in three languages', () => {
    const description = describeCommand(
      makeCommand(COMMAND_KIND.UpdateSettings, { soundEnabled: false }),
      model,
    );
    expect(description.ok).toBe(true);
    if (!description.ok) return;
    expect(formatMessage('ru', description.message)).toBe('Настройки сохранены');
    expect(formatMessage('en', description.message)).toBe('Settings saved');
    expect(formatMessage('pl', description.message)).toBe('Ustawienia zapisane');
  });

  it('answers invalid_payload for a malformed command, never throws', () => {
    const envelope = { ...TEST_ENVELOPE, kind: COMMAND_KIND.UpdateSettings, payload: {} };
    expect(describeCommand(envelope, model)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.InvalidPayload,
    });
  });
});
