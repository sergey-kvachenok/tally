import { describe, expect, it } from 'vitest';

import { LOCALES } from '../../model/constants';
import { TABLE_NAME } from '../../model/row-change-tables';
import { formatMessage } from '../../i18n/format';
import { createMemoryModel, makeCommand, makeSettings, TEST_ID } from '../../testing';
import { COMMAND_KIND } from '../vocabulary';
import { describeCommand } from './describe-command';

const model = createMemoryModel({ [TABLE_NAME.UserSettings]: [makeSettings()] });

describe('describeCommand', () => {
  it.each([
    [
      makeCommand(COMMAND_KIND.UpdateSettings, { restTimerEnabled: false }),
      ['Настройки сохранены', 'Settings saved', 'Ustawienia zapisane'],
    ],
    [
      makeCommand(COMMAND_KIND.DeleteWorkoutSet, { id: TEST_ID.WorkoutSet }),
      ['Подход удалён', 'Set deleted', 'Usunięto serię'],
    ],
  ])('describes $kind in three languages', (command, texts) => {
    const description = describeCommand(command, model);
    if (description?.ok !== true) throw new Error('no description');
    expect(LOCALES.map((locale) => formatMessage(locale, description.message))).toEqual(texts);
  });
});
