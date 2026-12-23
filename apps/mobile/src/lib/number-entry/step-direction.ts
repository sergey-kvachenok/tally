/** Which way a tap of − or + goes. */
export const STEP = { Down: -1, Up: 1 } as const;
export type StepDirection = (typeof STEP)[keyof typeof STEP];
