// Every interface string has a key here; screens never hold literal copy. No abbreviations
// in values (UI principles). Voice phrases join this file in S12.

export const MESSAGE_KEY = {
  AppName: 'app.name',
  TabToday: 'tab.today',
  TabProgram: 'tab.program',
  TabLibrary: 'tab.library',
  TabProgress: 'tab.progress',
  ScreenStub: 'screen.stub',
  Offline: 'status.offline',
  Undo: 'action.undo',
  ThemeChalk: 'theme.chalk',
  ThemeClay: 'theme.clay',
  ThemeSteel: 'theme.steel',
  ThemeNight: 'theme.night',
  ThemeModeSystem: 'themeMode.system',
  ThemeModeLight: 'themeMode.light',
  ThemeModeDark: 'themeMode.dark',
} as const;
export type MessageKey = (typeof MESSAGE_KEY)[keyof typeof MESSAGE_KEY];

/** A locale is complete only when it has every key: the type refuses a missing one. */
export type Messages = Readonly<Record<MessageKey, string>>;
