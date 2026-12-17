// Logs: UI events, command results, devices.

export const DEVICE_PLATFORM = { Android: 'android', Ios: 'ios' } as const;
export type DevicePlatform = (typeof DEVICE_PLATFORM)[keyof typeof DEVICE_PLATFORM];

export const UI_EVENT_KIND = {
  ScreenView: 'screen_view',
  ScreenLeave: 'screen_leave',
  Tap: 'tap',
  Crash: 'crash',
} as const;
export type UiEventKind = (typeof UI_EVENT_KIND)[keyof typeof UI_EVENT_KIND];

export const COMMAND_RESULT = { Applied: 'applied', Refused: 'refused' } as const;
export type CommandResult = (typeof COMMAND_RESULT)[keyof typeof COMMAND_RESULT];
