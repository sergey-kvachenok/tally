import { useMemo } from 'react';

import { haptic } from '@/lib/haptics/haptics';
import { appStore } from '@/lib/store/app-store';
import { dispatchCommand, dispatchGroup, runGesture } from '@/lib/store/dispatcher-registry';

import { createWorkoutActions, type WorkoutActions } from '../actions/workout-actions';

/** The screen's gestures over the app's dispatcher and store; stable for the screen's life. */
export const useWorkoutActions = (): WorkoutActions =>
  useMemo(
    () =>
      createWorkoutActions({
        dispatch: dispatchCommand,
        group: dispatchGroup,
        getState: appStore.getState,
        haptic,
        gesture: runGesture,
      }),
    [],
  );
