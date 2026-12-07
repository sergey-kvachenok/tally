import type { WorkoutActionDeps } from './action-deps';
import { createCardActions } from './card-actions';
import { createNoteActions } from './note-actions';
import { createRowActions } from './row-actions';
import { createSetActions } from './set-actions';

/** Every gesture of the workout screen, each one command (or one gesture group). */
export const createWorkoutActions = (deps: WorkoutActionDeps) => ({
  ...createRowActions(deps),
  ...createSetActions(deps),
  ...createCardActions(deps),
  ...createNoteActions(deps),
});

export type WorkoutActions = ReturnType<typeof createWorkoutActions>;
