import { describe, expect, it } from 'vitest';

import { LOCALES } from '../model/constants';
import { MESSAGES } from './catalog';
import { formatMessage, placeholdersOf } from './format';
import { MESSAGE_KEY } from './keys';
import {
  exerciseCountMessage,
  groupArchivedMessage,
  groupArchiveMessage,
  groupTileMessage,
  withoutGroupMessage,
} from './library-messages';
import { discardedMessage, refusedMessage, unsentMessage } from './sync-messages';

const CHEST = { key: 'chest', ownName: null, isArchived: false };

describe('formatMessage', () => {
  it('fills parameters, formats numbers and translates nested messages', () => {
    const nested = {
      key: MESSAGE_KEY.ThemeLater,
      params: { theme: { key: MESSAGE_KEY.ThemeClay } },
    };
    expect(formatMessage('ru', nested)).toBe('Глина · позже');
    expect(formatMessage('en', nested)).toBe('Clay · later');
    const number = { key: MESSAGE_KEY.ToastTooSmall, params: { min: 2.5 } };
    expect(formatMessage('ru', number)).toBe('Не меньше 2,5');
  });

  it.each([
    ['ru', ['1 изменение — отправится', '3 изменения — отправятся', '5 изменений — отправятся']],
    ['ru', ['11 изменений — отправятся', '12 изменений — отправятся', '21 изменение — отправится']],
    ['ru', ['22 изменения — отправятся', '111 изменений — отправятся']],
    ['pl', ['1 zmiana — wyślemy', '3 zmiany — wyślemy', '5 zmian — wyślemy', '12 zmian — wyślemy']],
    ['pl', ['21 zmian — wyślemy', '22 zmiany — wyślemy', '112 zmian — wyślemy']],
    ['en', ['1 change — will be sent', '2 changes — will be sent', '21 changes — will be sent']],
  ] as const)('writes the words that agree with a number in its form: %s', (locale, texts) => {
    for (const text of texts) {
      expect(formatMessage(locale, unsentMessage(parseInt(text, 10), 'network'))).toContain(text);
    }
  });

  // The texts of requirements 8 «Аккаунт» and «Сервер не принял изменение».
  it('names what the waiting changes wait for', () => {
    const waiting = 'Не отправлено: 2 изменения — отправятся, когда';
    expect(formatMessage('ru', unsentMessage(2, 'network'))).toBe(`${waiting} будет сеть`);
    expect(formatMessage('ru', unsentMessage(2, 'session'))).toBe(`${waiting} войдёте снова`);
    expect(formatMessage('ru', unsentMessage(2, 'refusal'))).toBe(
      `${waiting} решите, что делать с непринятым изменением`,
    );
  });

  it.each([
    [1, '1 изменение. Сервер его не принял, на телефоне оно есть.'],
    [2, '2 изменения. Сервер их не принял, на телефоне они есть.'],
    [21, '21 изменение. Сервер их не принял, на телефоне они есть.'],
  ])('says of %s refused changes how many they are', (count, text) => {
    expect(formatMessage('ru', refusedMessage(count))).toBe(`Не сохранено в аккаунте: ${text}`);
  });

  it('says how many exercises have no group', () => {
    expect(formatMessage('ru', withoutGroupMessage(1))).toBe('1 упражнение без группы');
    expect(formatMessage('ru', withoutGroupMessage(2))).toBe('2 упражнения без группы');
  });

  it('says how many were discarded', () => {
    expect(formatMessage('ru', discardedMessage(1))).toBe('Убрано: 1 изменение');
    expect(formatMessage('pl', discardedMessage(5))).toBe('Odrzucono: 5 zmian');
  });

  it.each([
    ['ru', ['0 упражнений', '1 упражнение', '4 упражнения', '11 упражнений', '24 упражнения']],
    ['en', ['0 exercises', '1 exercise', '4 exercises', '11 exercises', '24 exercises']],
    ['pl', ['0 ćwiczeń', '1 ćwiczenie', '4 ćwiczenia', '11 ćwiczeń', '24 ćwiczenia']],
  ] as const)('says how many exercises there are: %s', (locale, texts) => {
    for (const text of texts) {
      expect(formatMessage(locale, exerciseCountMessage(parseInt(text, 10)))).toBe(text);
    }
  });

  it('names a group with its count', () => {
    const tile = groupTileMessage(CHEST, 21);
    expect(formatMessage('ru', tile)).toBe('Грудь, 21 упражнение');
    const own = groupTileMessage({ ...CHEST, key: 'id', ownName: 'Мои базовые' }, 0);
    expect(formatMessage('ru', own)).toBe('Мои базовые, 0 упражнений');
  });

  it('says what goes to the archive with a group', () => {
    expect(formatMessage('ru', groupArchivedMessage(CHEST, 8))).toBe(
      'В архиве: Грудь (8 упражнений)',
    );
    const line = (count: number) => formatMessage('ru', groupArchiveMessage(count));
    expect(line(1)).toBe('1 упражнение уйдёт в архив вместе с группой');
    expect(line(3)).toBe('3 упражнения уйдут в архив вместе с группой');
    expect(line(8)).toBe('8 упражнений уйдут в архив вместе с группой');
  });

  it('leaves a missing parameter visible instead of guessing', () => {
    expect(formatMessage('en', { key: MESSAGE_KEY.ThemeLater })).toBe('{theme} · later');
  });

  it('every locale uses the same parameters for every key', () => {
    for (const key of Object.values(MESSAGE_KEY)) {
      const expected = [...placeholdersOf(MESSAGES.ru[key])].sort();
      for (const locale of LOCALES) {
        expect([...placeholdersOf(MESSAGES[locale][key])].sort(), `${locale}:${key}`).toEqual(
          expected,
        );
      }
    }
  });
});
