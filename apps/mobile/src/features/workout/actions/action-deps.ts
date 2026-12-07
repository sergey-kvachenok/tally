import { COMMAND_SOURCE } from '@tally/shared/commands';

import type { Haptic } from '@/lib/haptics/haptic-kind';
import type { AppState } from '@/lib/store/app-state';
import type { DispatchGroup } from '@/lib/store/dispatch-group';
import type { Dispatch } from '@/lib/store/dispatch-types';
import type { GestureRunner } from '@/lib/store/gesture';

// What the workout gestures need: the dispatcher, the gesture group, and the store read at the
// moment of the gesture (never a stale render). The app binds the real ones; tests a harness.

export type WorkoutActionDeps = {
  readonly dispatch: Dispatch;
  readonly group: DispatchGroup;
  readonly getState: () => AppState;
  /** Plays a haptic (none in tests and web previews). */
  readonly haptic: (kind: Haptic) => void;
  /** Several dispatches as one gesture: one transaction, one store notification. */
  readonly gesture: GestureRunner;
};

export const UI = COMMAND_SOURCE.Ui;
