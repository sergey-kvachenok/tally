// Every interface string has a key here; screens never hold literal copy. No abbreviations
// in values (UI principles). `{name}` in a value is a parameter filled by formatMessage; every
// locale uses the same parameters (tested).

export const MESSAGE_KEY = {
  TabToday: 'tab.today',
  TabProgram: 'tab.program',
  TabLibrary: 'tab.library',
  TabProgress: 'tab.progress',
  TabSettings: 'tab.settings',
  ScreenStub: 'screen.stub',
  // Settings (requirements 8): the sections, each setting with its hint and its choices.
  SettingsApp: 'settings.app',
  SettingsWorkout: 'settings.workout',
  SettingsAccount: 'settings.account',
  SettingLanguage: 'setting.language',
  SettingLanguageHint: 'setting.language.hint',
  SettingTheme: 'setting.theme',
  ThemeChalk: 'theme.chalk',
  ThemeClay: 'theme.clay',
  ThemeSteel: 'theme.steel',
  ThemeNight: 'theme.night',
  ThemeLater: 'theme.later',
  SettingMode: 'setting.mode',
  SettingModeHint: 'setting.mode.hint',
  ModeSystem: 'mode.system',
  ModeLight: 'mode.light',
  ModeDark: 'mode.dark',
  SettingSignal: 'setting.signal',
  SettingSignalHint: 'setting.signal.hint',
  SignalVibration: 'signal.vibration',
  SignalSound: 'signal.sound',
  SettingWeightUnit: 'setting.weightUnit',
  SettingDistanceUnit: 'setting.distanceUnit',
  SettingUnitHint: 'setting.unit.hint',
  UnitKg: 'unit.kg',
  UnitLb: 'unit.lb',
  UnitKm: 'unit.km',
  UnitMi: 'unit.mi',
  SettingRestTimer: 'setting.restTimer',
  SettingRestTimerHintOwn: 'setting.restTimer.hintOwn',
  SettingRestTimerHintOff: 'setting.restTimer.hintOff',
  On: 'value.on',
  Off: 'value.off',
  AccountHint: 'account.hint',
  Rest: 'field.rest',
  Less: 'action.less',
  More: 'action.more',
  Undo: 'action.undo',
  Retry: 'action.retry',
  Discard: 'action.discard',
  SignInAgain: 'action.signInAgain',
  // The changes that wait for the network (requirements 8 «Аккаунт»), then the counted words of
  // plural.ts.
  SyncNotSent: 'sync.notSent',
  ChangesOne: 'plural.changes.one',
  ChangesFew: 'plural.changes.few',
  ChangesMany: 'plural.changes.many',
  WillBeSentOne: 'plural.willBeSent.one',
  WillBeSentFew: 'plural.willBeSent.few',
  WillBeSentMany: 'plural.willBeSent.many',
  // What the waiting changes wait for (sync-messages.ts).
  WhenNetwork: 'when.network',
  WhenSignedIn: 'when.signedIn',
  WhenRefusalDecided: 'when.refusalDecided',
  // The plaque of a refused change (requirements 8 «Сервер не принял изменение»): its text, and
  // what its actions need.
  RefusedOne: 'refused.one',
  RefusedMany: 'refused.many',
  RefusedNeedsNetwork: 'refused.needsNetwork',
  RefusedNeedsSignIn: 'refused.needsSignIn',
  // The sync plaque (requirements 8): a queue that keeps failing, a lost session.
  SyncRetrying: 'sync.retrying',
  SyncSignedOut: 'sync.signedOut',
  // Failure screens: a render that threw (ErrorBoundary), a runtime that did not start.
  ErrorSomethingWrong: 'error.somethingWrong',
  ErrorStartFailed: 'error.startFailed',
  // Toasts: after a command (the "Undo" toast), after a failed gesture or undo, and the
  // discard toasts of requirements 8.
  ToastUpdateSettings: 'toast.updateSettings',
  ToastDiscarded: 'toast.discarded',
  ToastDiscardFailed: 'toast.discardFailed',
  ToastGestureFailed: 'toast.gestureFailed',
  ToastUndoFailed: 'toast.undoFailed',
  // A choice or a typed number that was refused: nothing changed.
  ToastThemeLater: 'toast.themeLater',
  ToastWrongTime: 'toast.wrongTime',
  ToastTooSmall: 'toast.tooSmall',
} as const;
export type MessageKey = (typeof MESSAGE_KEY)[keyof typeof MESSAGE_KEY];

/** A locale is complete only when it has every key: the type refuses a missing one. */
export type Messages = Readonly<Record<MessageKey, string>>;
