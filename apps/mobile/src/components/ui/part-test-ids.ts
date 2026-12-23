/** The testID of the toast on screen: there is one. */
export const TOAST_TEST_ID = 'toast';

/** The testIDs of the parts a component adds to its own; the tests find the parts by them. */
export const PART_TEST_ID = {
  /** The button at the end of a screen's header, or of the toast. */
  action: (testID: string): string => `${testID}-action`,
  /** The way out of a sheet, and what is beside the sheet. */
  cancel: (testID: string): string => `${testID}-cancel`,
  outside: (testID: string): string => `${testID}-outside`,
  back: (testID: string): string => `${testID}-back`,
  clear: (testID: string): string => `${testID}-clear`,
} as const;
