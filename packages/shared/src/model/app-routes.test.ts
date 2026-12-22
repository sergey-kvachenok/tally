import { describe, expect, it } from 'vitest';

import { FIRST_TAB, TABS } from './app-routes';

describe('the tab bar', () => {
  // Requirements 1: «Сегодня · Программа · Библиотека · Прогресс · Настройки».
  it('has the five tabs of requirements 1, in its order', () => {
    expect(TABS).toEqual(['today', 'program', 'library', 'progress', 'settings']);
  });

  it('starts on Today', () => {
    expect(FIRST_TAB).toBe('today');
  });
});
