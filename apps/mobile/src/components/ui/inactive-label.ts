/** What TalkBack says of an action that cannot run now: its name, then what is missing for it. */
export const inactiveLabel = (label: string, reason: string): string => `${label}. ${reason}`;
