// Logs: UI events, voice turns, command results, devices (0002, 0009).

export const DEVICE_PLATFORM = { Android: 'android', Ios: 'ios' } as const;
export type DevicePlatform = (typeof DEVICE_PLATFORM)[keyof typeof DEVICE_PLATFORM];

export const UI_EVENT_KIND = {
  ScreenView: 'screen_view',
  ScreenLeave: 'screen_leave',
  Tap: 'tap',
  Crash: 'crash',
} as const;
export type UiEventKind = (typeof UI_EVENT_KIND)[keyof typeof UI_EVENT_KIND];

export const VOICE_PATH = { Grammar: 'grammar', Model: 'model', None: 'none' } as const;
export type VoicePath = (typeof VOICE_PATH)[keyof typeof VOICE_PATH];

export const VOICE_OUTCOME = {
  Applied: 'applied',
  Edited: 'edited',
  Rejected: 'rejected',
  Offtopic: 'offtopic',
  Unclear: 'unclear',
} as const;
export type VoiceOutcome = (typeof VOICE_OUTCOME)[keyof typeof VOICE_OUTCOME];

export const COMMAND_RESULT = { Applied: 'applied', Refused: 'refused' } as const;
export type CommandResult = (typeof COMMAND_RESULT)[keyof typeof COMMAND_RESULT];
