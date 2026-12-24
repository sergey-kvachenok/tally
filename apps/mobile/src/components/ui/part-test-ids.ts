/** The testID of the toast on screen: there is one. */
export const TOAST_TEST_ID = 'toast';

/** The testIDs of the parts a component adds to its own; the tests find the parts by them. */
export const PART_TEST_ID = {
  /** The button at the end of a screen's header, or of the toast. */
  action: (testID: string): string => `${testID}-action`,
  /** «⋯» at the end of a screen's header. */
  menu: (testID: string): string => `${testID}-menu`,
  /** What ends the state a screen is in, there too. */
  done: (testID: string): string => `${testID}-done`,
  /** The way out of a sheet, and what is beside a sheet or a menu. */
  cancel: (testID: string): string => `${testID}-cancel`,
  outside: (testID: string): string => `${testID}-outside`,
  back: (testID: string): string => `${testID}-back`,
  clear: (testID: string): string => `${testID}-clear`,
  /** «−» and «+» of a stepper. */
  less: (testID: string): string => `${testID}-less`,
  more: (testID: string): string => `${testID}-more`,
  /** The line that folds and unfolds the rest. */
  toggle: (testID: string): string => `${testID}-toggle`,
  /** Of a list: a row by its place, the one that is open, what takes that one away, and one more. */
  row: (testID: string, index: number): string => `${testID}-${index}`,
  open: (testID: string): string => `${testID}-open`,
  delete: (testID: string): string => `${testID}-delete`,
  add: (testID: string): string => `${testID}-add`,
} as const;
