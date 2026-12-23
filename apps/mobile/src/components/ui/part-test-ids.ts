/** The testIDs of the parts a component adds to its own; the tests find the parts by them. */
export const PART_TEST_ID = {
  /** The button at the end of a screen's header. */
  action: (screen: string): string => `${screen}-action`,
  back: (testID: string): string => `${testID}-back`,
  clear: (testID: string): string => `${testID}-clear`,
} as const;
