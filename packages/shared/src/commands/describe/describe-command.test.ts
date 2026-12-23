import { describe, expect, it } from 'vitest';

import { TABLE_NAME } from '../../model/row-change-tables';
import { formatMessage } from '../../i18n/format';
import { createMemoryModel, makeCommand, makeSettings } from '../../testing';
import { COMMAND_KIND } from '../vocabulary';
import { describeCommand } from './describe-command';

const model = createMemoryModel({ [TABLE_NAME.UserSettings]: [makeSettings()] });

describe('describeCommand', () => {
  it('describes UpdateSettings in three languages', () => {
    const description = describeCommand(
      makeCommand(COMMAND_KIND.UpdateSettings, { restTimerEnabled: false }),
      model,
    );
    expect(description?.ok).toBe(true);
    if (description?.ok !== true) return;
    expect(formatMessage('ru', description.message)).toBe('Настройки сохранены');
    expect(formatMessage('en', description.message)).toBe('Settings saved');
    expect(formatMessage('pl', description.message)).toBe('Ustawienia zapisane');
  });
});
