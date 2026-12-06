// Program constants (0006).

export const ROUND_ITEM_STATUS = { Pending: 'pending', Done: 'done', Skipped: 'skipped' } as const;
export type RoundItemStatus = (typeof ROUND_ITEM_STATUS)[keyof typeof ROUND_ITEM_STATUS];

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export const WEEKDAY_MIN = 1;
export const WEEKDAY_MAX = 7;

export const TEMPLATE_NAME_MAX_LENGTH = 80;
export const NOTE_MAX_LENGTH = 2000;
