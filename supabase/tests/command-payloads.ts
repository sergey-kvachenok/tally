// Valid payloads of the workout-core commands for server tests; a test overrides only what
// it is about. Shapes are the shared payload schemas (PayloadOf<kind>).
import type { COMMAND_KIND, PayloadOf } from '@tally/shared/commands';
import {
  FINISH_KIND,
  SET_TYPE,
  SET_TYPE_SOURCE,
  UI_EVENT_KIND,
  WEIGHT_UNIT,
} from '@tally/shared/model';
import { TEST_ID, testIsoAt } from '@tally/shared/testing';

const DEFAULT_REST_SEC = 90;
const PLANNED_REST_SEC = 120;

export const setRef = (setId: string, workoutExerciseId: string = TEST_ID.Card) => ({
  setId,
  workoutExerciseId,
});

export const startWorkoutPayload = (
  workoutId: string,
  startedAt: string,
): PayloadOf<typeof COMMAND_KIND.StartWorkout> => ({
  workoutId,
  templateId: null,
  templateVersionId: null,
  programRoundItemId: null,
  startedAt,
  defaultRestSec: DEFAULT_REST_SEC,
  displayUnit: WEIGHT_UNIT.Kg,
});

export const finishWorkoutPayload = (
  workoutId: string,
  finishedAt: string,
): PayloadOf<typeof COMMAND_KIND.FinishWorkout> => ({
  workoutId,
  finishedAt,
  finishKind: FINISH_KIND.Manual,
});

export const addSetPayload = (
  setId: string,
  setNo: number,
  workoutExerciseId: string = TEST_ID.Card,
): PayloadOf<typeof COMMAND_KIND.AddSet> => ({
  ...setRef(setId, workoutExerciseId),
  setNo,
  roundNo: null,
  setType: SET_TYPE.Work,
  typeSource: SET_TYPE_SOURCE.Auto,
  inputUnit: WEIGHT_UNIT.Kg,
  plannedWeightKg: 100,
  plannedReps: 5,
  plannedSeconds: null,
  plannedRestSec: PLANNED_REST_SEC,
});

export const logSetPayload = (
  setId: string,
  doneAt: string,
  overrides: Partial<PayloadOf<typeof COMMAND_KIND.LogSet>> = {},
): PayloadOf<typeof COMMAND_KIND.LogSet> => ({
  ...setRef(setId),
  weightKg: 100,
  reps: 5,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: WEIGHT_UNIT.Kg,
  inputValue: 100,
  plannedRestSec: PLANNED_REST_SEC,
  actualRestSec: null,
  doneAt,
  ...overrides,
});

export const uiEventPayload = (
  eventId: string,
  seconds: number,
): PayloadOf<typeof COMMAND_KIND.LogUiEvent> => ({
  eventId,
  kind: UI_EVENT_KIND.Tap,
  screen: 'workout',
  element: 'log_set',
  occurredAt: testIsoAt(seconds),
});
