// Every interface string has a key here; screens never hold literal copy. No abbreviations
// in values (UI principles). `{name}` in a value is a parameter filled by formatMessage; every
// locale uses the same parameters (tested).

export const MESSAGE_KEY = {
  TabToday: 'tab.today',
  TabProgram: 'tab.program',
  TabLibrary: 'tab.library',
  TabProgress: 'tab.progress',
  ScreenStub: 'screen.stub',
  Undo: 'action.undo',
  Retry: 'action.retry',
  Discard: 'action.discard',
  SignInAgain: 'action.signInAgain',
  // The sync plaque (requirements 8): commands a rule refused, a queue that keeps failing, a
  // lost session.
  SyncNotSaved: 'sync.notSaved',
  ActionsOne: 'plural.actions.one',
  ActionsFew: 'plural.actions.few',
  ActionsMany: 'plural.actions.many',
  ActionsOther: 'plural.actions.other',
  SyncRetrying: 'sync.retrying',
  SyncSignedOut: 'sync.signedOut',
  // Failure screens: a render that threw (ErrorBoundary), a runtime that did not start.
  ErrorSomethingWrong: 'error.somethingWrong',
  ErrorStartFailed: 'error.startFailed',
  // Toasts: after a command (the "Undo" toast), after a failed gesture or undo, and the
  // discard toasts of requirements 8.
  ToastUpdateSettings: 'toast.updateSettings',
  ToastUnsavedDiscarded: 'toast.unsavedDiscarded',
  ToastDiscardFailed: 'toast.discardFailed',
  ToastGestureFailed: 'toast.gestureFailed',
  ToastUndoFailed: 'toast.undoFailed',
} as const;
export type MessageKey = (typeof MESSAGE_KEY)[keyof typeof MESSAGE_KEY];

/** A locale is complete only when it has every key: the type refuses a missing one. */
export type Messages = Readonly<Record<MessageKey, string>>;
