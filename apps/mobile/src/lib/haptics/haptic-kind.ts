// The haptics of the UI principles: light on a stepper or a choice, medium on "✓ Set", success
// on a record or a finished workout; signal = the timed set's alert. haptics.ts plays them.

export const HAPTIC = {
  Light: 'light',
  Medium: 'medium',
  Success: 'success',
  Signal: 'signal',
} as const;
export type Haptic = (typeof HAPTIC)[keyof typeof HAPTIC];
