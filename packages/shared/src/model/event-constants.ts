// Command results.

export const COMMAND_RESULT = { Applied: 'applied', Refused: 'refused' } as const;
export type CommandResult = (typeof COMMAND_RESULT)[keyof typeof COMMAND_RESULT];
