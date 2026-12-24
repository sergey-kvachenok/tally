import { distanceIn, nextGroupPlace } from '@tally/shared/exercise';
import {
  DISTANCE_UNIT,
  type ExerciseSet,
  EXERCISE_TYPE,
  type GroupPlace,
  MUSCLE_GROUP,
  TABLE_NAME,
  WEIGHT_UNIT,
} from '@tally/shared/model';
import {
  makeArchivedExercise,
  makeArchivedGroup,
  makeExercise,
  makeExerciseEdits,
  makeExerciseEditSet,
  makeExerciseSet,
  makeGroupPlace,
  makeOwnGroup,
  makeSettings,
  type MemorySeed,
  testUuid,
} from '@tally/shared/testing';

import { detectLocale } from '../i18n/use-messages';
import type { SyncStatus } from '../store/app-state';
import type { PreviewParams } from './preview-params';
import {
  PREVIEW_CATALOG,
  PREVIEW_EXERCISE,
  PREVIEW_GROUP,
  PREVIEW_NAME,
  PREVIEW_SYNC,
  type PreviewSync,
} from './preview-query';
import { previewWorkoutSeed } from './preview-workout';

const ROW = makeExercise({
  id: PREVIEW_EXERCISE.InGroup,
  name: PREVIEW_NAME.InGroup,
  muscleGroup: MUSCLE_GROUP.UpperBack,
  ownEquipment: 'Смит',
  usesOwnEquipment: true,
  weightUnit: WEIGHT_UNIT.Kg,
  restSec: 120,
  note: 'Скамья на 3',
});
const HANG = makeExercise({
  id: PREVIEW_EXERCISE.WithoutGroup,
  name: 'Вис на кольцах',
  type: EXERCISE_TYPE.Time,
  muscleGroup: null,
});
const RUN = makeExercise({
  id: PREVIEW_EXERCISE.Cardio,
  name: 'Бег в парке',
  type: EXERCISE_TYPE.Cardio,
  recordsDistance: true,
  recordsTime: true,
});
const OWN_GROUPS = [
  makeOwnGroup({ id: PREVIEW_GROUP.Own, name: PREVIEW_NAME.OwnGroup }),
  makeOwnGroup({ id: PREVIEW_GROUP.Empty, name: 'Зал у дома' }),
  makeOwnGroup({ id: PREVIEW_GROUP.Archived, name: PREVIEW_NAME.ArchivedGroup }),
];
/** Each stands after those before it, as when it was created. */
const OWN_PLACES = OWN_GROUPS.reduce<readonly GroupPlace[]>(
  (places, { id: ownGroupId }) => [
    ...places,
    makeGroupPlace({
      id: testUuid(240 + places.length),
      muscleGroup: null,
      ownGroupId,
      position: nextGroupPlace(places),
    }),
  ],
  [],
);
const PRESS = makeExercise({
  id: PREVIEW_EXERCISE.InOwnGroup,
  name: 'Жим гири стоя',
  muscleGroup: null,
  ownGroupId: PREVIEW_GROUP.Own,
});
const SWING = makeExercise({
  id: PREVIEW_EXERCISE.InArchivedGroup,
  name: 'Махи гирей',
  muscleGroup: null,
  ownGroupId: PREVIEW_GROUP.Archived,
});
/** Renamed, with a rest, a note and sets of the user's; its group stays, so the tiles count as the catalog's. */
const EDITED = makeExerciseEdits({
  exerciseSlug: PREVIEW_CATALOG.Edited,
  name: PREVIEW_NAME.Edited,
  weightUnit: WEIGHT_UNIT.Kg,
  restSec: 180,
  note: 'Лопатки сведены',
});
const kg = (weight: number) => ({ weight, weightUnit: WEIGHT_UNIT.Kg }) as const;
const setsOf = (
  exerciseId: string,
  firstId: number,
  ...sets: readonly Partial<ExerciseSet>[]
): readonly ExerciseSet[] =>
  sets.map((values, position) =>
    makeExerciseSet({ ...values, id: testUuid(firstId + position), exerciseId, position }),
  );

/** The rows a preview starts from: own exercises and groups, an edited exercise of the catalog, a group and an exercise in the archive, and the settings row that picks its theme and mode; the language is the browser's. */
export const previewSeed = (params: PreviewParams, now: Date): MemorySeed => ({
  ...previewWorkoutSeed(params.workout, now),
  [TABLE_NAME.UserSettings]: [
    makeSettings({ theme: params.theme, themeMode: params.mode, locale: detectLocale() }),
  ],
  [TABLE_NAME.Exercises]: [ROW, HANG, RUN, PRESS, SWING],
  [TABLE_NAME.OwnGroups]: OWN_GROUPS,
  [TABLE_NAME.GroupPlaces]: OWN_PLACES,
  [TABLE_NAME.ArchivedGroups]: [
    makeArchivedGroup({
      id: testUuid(250),
      muscleGroup: null,
      ownGroupId: PREVIEW_GROUP.Archived,
    }),
  ],
  [TABLE_NAME.ArchivedExercises]: [
    makeArchivedExercise({ id: testUuid(251), exerciseSlug: PREVIEW_CATALOG.Archived }),
  ],
  [TABLE_NAME.ExerciseSets]: [
    ...setsOf(
      ROW.id,
      200,
      { ...kg(60), reps: 10 },
      { ...kg(70), reps: 8, isCustomized: true },
      { ...kg(70), reps: 6, isCustomized: true },
    ),
    ...setsOf(HANG.id, 210, { timeSec: 60 }),
    ...setsOf(PRESS.id, 224, { ...kg(16), reps: 12 }),
    ...setsOf(SWING.id, 226, { ...kg(24), reps: 15 }),
    ...setsOf(RUN.id, 220, { ...distanceIn(5, DISTANCE_UNIT.Km), timeSec: 1800 }),
  ],
  [TABLE_NAME.ExerciseEdits]: [EDITED],
  [TABLE_NAME.ExerciseEditSets]: [80, 90].map((weight, position) =>
    makeExerciseEditSet({
      ...kg(weight),
      id: testUuid(230 + position),
      position,
      reps: 5,
      isCustomized: position > 0,
    }),
  ),
});

const REFUSED: Partial<SyncStatus> = { refused: 1, pending: 3, isStalled: true };

/** What the store says of the sync in each state a preview may show. */
export const PREVIEW_SYNC_STATUS: Readonly<Record<PreviewSync, Partial<SyncStatus>>> = {
  [PREVIEW_SYNC.Sent]: {},
  [PREVIEW_SYNC.Refused]: REFUSED,
  [PREVIEW_SYNC.RefusedOffline]: { ...REFUSED, isOnline: false },
};
