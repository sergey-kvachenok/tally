// Command results and devices.

export const DEVICE_PLATFORM = { Android: 'android', Ios: 'ios' } as const;
export type DevicePlatform = (typeof DEVICE_PLATFORM)[keyof typeof DEVICE_PLATFORM];

export const COMMAND_RESULT = { Applied: 'applied', Refused: 'refused' } as const;
export type CommandResult = (typeof COMMAND_RESULT)[keyof typeof COMMAND_RESULT];
