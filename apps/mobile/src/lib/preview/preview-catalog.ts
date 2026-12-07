import { catalogName, type LocalizedNames } from '@tally/shared/i18n';
import { EXERCISE_TYPE, type ExerciseType, type UserExercise } from '@tally/shared/model';
import { makeUserExercise, testUuid } from '@tally/shared/testing';

import type { ExerciseOption } from '../library/exercise-option';

// The exercises of the web previews: catalog names in three languages, as the phone has them.

type Entry = {
  readonly id: string;
  readonly names: LocalizedNames;
  readonly type: ExerciseType;
  readonly step: number;
};

export const PREVIEW_EXERCISE = {
  Squat: {
    id: testUuid(9001),
    names: { ru: 'Присед', en: 'Squat', pl: 'Przysiad' },
    type: EXERCISE_TYPE.WeightReps,
    step: 2.5,
  },
  Bench: {
    id: testUuid(9002),
    names: { ru: 'Жим лёжа', en: 'Bench press', pl: 'Wyciskanie leżąc' },
    type: EXERCISE_TYPE.WeightReps,
    step: 2.5,
  },
  Rdl: {
    id: testUuid(9003),
    names: { ru: 'Румынская тяга', en: 'Romanian deadlift', pl: 'Martwy ciąg rumuński' },
    type: EXERCISE_TYPE.WeightReps,
    step: 2.5,
  },
  Plank: {
    id: testUuid(9004),
    names: { ru: 'Планка', en: 'Plank', pl: 'Deska' },
    type: EXERCISE_TYPE.Time,
    step: 2.5,
  },
} as const satisfies Record<string, Entry>;

/** Catalog exercises nobody touched yet: only the search sheet lists them. */
const UNTOUCHED: readonly Entry[] = [
  {
    id: testUuid(9011),
    names: { ru: 'Жим ногами', en: 'Leg press', pl: 'Wypychanie nogami' },
    type: EXERCISE_TYPE.WeightReps,
    step: 5,
  },
  {
    id: testUuid(9012),
    names: {
      ru: 'Жим гантелей на наклонной',
      en: 'Incline dumbbell press',
      pl: 'Wyciskanie hantli na skosie',
    },
    type: EXERCISE_TYPE.WeightReps,
    step: 2,
  },
  {
    id: testUuid(9013),
    names: { ru: 'Тяга штанги в наклоне', en: 'Bent-over row', pl: 'Wiosłowanie sztangą' },
    type: EXERCISE_TYPE.WeightReps,
    step: 2.5,
  },
];

const catalogIdOf = (entry: Entry): string => entry.id.replace(/^0/, 'c');

const TOUCHED: readonly Entry[] = Object.values(PREVIEW_EXERCISE);

export const previewLibrary = (): readonly UserExercise[] =>
  TOUCHED.map((e) =>
    makeUserExercise({
      id: e.id,
      catalogId: catalogIdOf(e),
      name: null,
      type: e.type,
      stepKg: e.step,
    }),
  );

export const previewCatalogIds = (): readonly string[] =>
  [...TOUCHED, ...UNTOUCHED].map(catalogIdOf);

export const previewCatalogNames = (): Readonly<Record<string, LocalizedNames>> =>
  Object.fromEntries([...TOUCHED, ...UNTOUCHED].map((e) => [catalogIdOf(e), e.names]));

export const previewOptions = (): readonly ExerciseOption[] =>
  [...TOUCHED, ...UNTOUCHED].map((e) => ({
    key: e.id,
    exerciseId: TOUCHED.includes(e) ? e.id : null,
    catalogId: catalogIdOf(e),
    name: catalogName(e.names),
    synonyms: [],
    type: e.type,
    equipment: null,
    stepKg: e.step,
    stepLb: 5,
  }));
