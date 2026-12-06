// Every interface string has a key here; screens never hold literal copy. No abbreviations
// in values (UI principles). Voice phrases join this file in S12. `{name}` in a value is a
// parameter filled by formatMessage; every locale uses the same parameters (tested).

export const MESSAGE_KEY = {
  AppName: 'app.name',
  TabToday: 'tab.today',
  TabProgram: 'tab.program',
  TabLibrary: 'tab.library',
  TabProgress: 'tab.progress',
  ScreenStub: 'screen.stub',
  Offline: 'status.offline',
  SyncPending: 'status.syncPending',
  Undo: 'action.undo',
  ThemeChalk: 'theme.chalk',
  ThemeClay: 'theme.clay',
  ThemeSteel: 'theme.steel',
  ThemeNight: 'theme.night',
  ThemeModeSystem: 'themeMode.system',
  ThemeModeLight: 'themeMode.light',
  ThemeModeDark: 'themeMode.dark',
  UnitKg: 'unit.kg',
  UnitLb: 'unit.lb',
  // Toast after a command (the "Undo" toast and the toast after a voice command).
  ToastStartWorkout: 'toast.startWorkout',
  ToastDiscardWorkout: 'toast.discardWorkout',
  ToastClaimWorkoutHere: 'toast.claimWorkoutHere',
  ToastClaimWorkoutAway: 'toast.claimWorkoutAway',
  ToastFinishWorkout: 'toast.finishWorkout',
  ToastReopenWorkout: 'toast.reopenWorkout',
  ToastLogSet: 'toast.logSet',
  ToastLogSetWeightReps: 'toast.logSetWeightReps',
  ToastUnlogSet: 'toast.unlogSet',
  ToastEditSet: 'toast.editSet',
  ToastStartSet: 'toast.startSet',
  ToastStartSetCleared: 'toast.startSetCleared',
  ToastAddSet: 'toast.addSet',
  ToastDeleteSet: 'toast.deleteSet',
  ToastRestoreSet: 'toast.restoreSet',
  ToastLogUiEvent: 'toast.logUiEvent',
  ToastUpdateSettings: 'toast.updateSettings',
  // Shown once when the server refuses a command the phone already applied.
  ToastCommandRefused: 'toast.commandRefused',
} as const;
export type MessageKey = (typeof MESSAGE_KEY)[keyof typeof MESSAGE_KEY];

/** A locale is complete only when it has every key: the type refuses a missing one. */
export type Messages = Readonly<Record<MessageKey, string>>;
