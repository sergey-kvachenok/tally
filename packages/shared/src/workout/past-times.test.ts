import { describe, expect, it } from 'vitest';

import { setsAsRecorded } from '../exercise/exercise-form';
import type { Recording } from '../exercise/exercise-type';
import { EMPTY_SET_VALUES } from '../exercise/set-editor';
import { cardioFlagsOf } from '../model/cardio-fields';
import type { SetValues } from '../model/exercise';
import type { CardSettings, Workout } from '../model/workout';
import {
  createMemoryModel,
  makeExercise,
  makeHistory,
  makeSettings,
  type PastCard,
  testIsoAt,
  testUuid,
} from '../testing';
import { startSets } from './entry';
import { type PastTime, pastTimesOf, setsInPlaces } from './past-times';

// «Прошлый раз» and «Лучший раз» of requirements 3.2, over the rows of a history.

const BENCH: Recording = { type: 'weight_reps', ...cardioFlagsOf([]) };
const KEY = 'bench-press';

type Sets = PastCard['sets'];
const kg = (...sets: readonly (readonly [number, number])[]): Sets =>
  sets.map(([weight, reps]) => ({ weight, reps }));

type Time = {
  readonly day: string;
  readonly sets: Sets;
  readonly settings?: Partial<CardSettings>;
  readonly workout?: Partial<Workout>;
};
const time = (day: string, sets: Sets, settings: Partial<CardSettings> = {}): Time => ({
  day,
  sets,
  settings,
});

const timesOf = (exercise: Recording, ...times: readonly Time[]) => {
  const past = times.map(({ day, sets, settings = {}, workout = {} }) => ({
    workout: { localDay: day, ...workout },
    cards: [{ key: KEY, sets, settings: { ...exercise, ...settings } }],
  }));
  return pastTimesOf(exercise, createMemoryModel(makeHistory(past)).getPastSets(KEY));
};
/** The day of a time and its numbers: «100×5». */
const said = (past: PastTime | null) =>
  past && [
    past.localDay,
    ...past.sets.map(
      ({ weight, distance, reps }) => `${String(weight ?? distance)}×${String(reps)}`,
    ),
  ];

describe('the best time', () => {
  it('has the strongest set by the estimated maximum, whatever is done after it', () => {
    // 116.7 against 114: the heavier set of fewer repetitions.
    const times = timesOf(
      BENCH,
      time('2026-01-01', kg([80, 5], [100, 5], [60, 10])),
      time('2026-01-03', kg([90, 8], [90, 8])),
    );
    expect(said(times.best)).toEqual(['2026-01-01', '80×5', '100×5', '60×10']);
    expect(said(times.last)).toEqual(['2026-01-03', '90×8', '90×8']);
  });

  it('is the later one of two that are as strong, also on one day', () => {
    const day = '2026-01-01';
    const later = { ...time(day, kg([90, 10])), workout: { startedAt: testIsoAt(60) } };
    expect(said(timesOf(BENCH, later, time(day, kg([100, 6]))).best)).toEqual([day, '90×10']);
    const days = [time('2026-01-02', kg([100, 6])), time('2026-01-01', kg([100, 6], [60, 5]))];
    expect(said(timesOf(BENCH, ...days).best)).toEqual(['2026-01-02', '100×6']);
  });

  it('compares pounds and kilograms with nothing rounded', () => {
    const pounds = { weightUnit: 'lb' } as const;
    // 225 lb are 102.06 kg, and 226 lb are 102.51 kg.
    const with225 = [time('2026-01-01', kg([102.5, 5])), time('2026-01-02', kg([225, 5]), pounds)];
    const with226 = [time('2026-01-01', kg([102.5, 5])), time('2026-01-02', kg([226, 5]), pounds)];
    expect(said(timesOf(BENCH, ...with225).best)?.[0]).toBe('2026-01-01');
    expect(said(timesOf(BENCH, ...with226).best)?.[0]).toBe('2026-01-02');
  });

  it('counts no set without a number of the measure, and none that was not done', () => {
    const times = timesOf(
      BENCH,
      time('2026-01-01', [{ weight: 60, reps: 5 }]),
      time('2026-01-02', [{ weight: 200, reps: null }]),
      time('2026-01-03', [
        { weight: 50, reps: 5 },
        { weight: 200, reps: 5, doneAt: null },
      ]),
    );
    expect(said(times.best)).toEqual(['2026-01-01', '60×5']);
    expect(said(times.last)).toEqual(['2026-01-03', '50×5']);
  });

  it('of the body is by the repetitions, whatever weight was added or none', () => {
    const body: Recording = { ...BENCH, type: 'bodyweight' };
    const times = timesOf(
      body,
      time('2026-01-01', [{ weight: null, reps: 12 }]),
      time('2026-01-02', kg([20, 11], [0, 9])),
    );
    expect(said(times.best)).toEqual(['2026-01-01', 'null×12']);
  });
});

describe('the last time', () => {
  it('is of the latest day of the workouts, not of the latest start', () => {
    // The phone was far to the east for the first: its day is later, though it began earlier.
    const east = { ...time('2026-01-06', kg([60, 5])), workout: { startedAt: testIsoAt(0) } };
    const home = { ...time('2026-01-05', kg([70, 5])), workout: { startedAt: testIsoAt(3600) } };
    expect(said(timesOf(BENCH, east, home).last)).toEqual(['2026-01-06', '60×5']);
  });

  it('is there without a best one: cardio with no distance', () => {
    const run: Recording = { type: 'cardio', ...cardioFlagsOf(['distance', 'reps']) };
    const both = { distance: 5, reps: 40 };
    const times = timesOf(
      run,
      time('2026-01-01', [{ distance: null, reps: 30 }]),
      time('2026-01-02', [{ distance: null, reps: 40 }]),
    );
    expect(times.best).toBeNull();
    expect(said(times.last)).toEqual(['2026-01-02', 'null×40']);
    // The fields changed since: what was recorded says nothing now, or not of the distance.
    const onlyDistance: Recording = { type: 'cardio', ...cardioFlagsOf(['distance']) };
    const onlyReps = { ...run, ...cardioFlagsOf(['reps']) };
    const changed = timesOf(onlyDistance, time('2026-01-01', [{ distance: null, reps: 30 }]));
    expect(changed).toEqual({ best: null, last: null });
    const without = timesOf(onlyReps, time('2026-01-01', [both]));
    expect(without.best).toBeNull();
    expect(said(without.last)).toEqual(['2026-01-01', '5×40']);
  });

  it('is the first card of the exercise when the last workout had it twice', () => {
    const cards = [kg([50, 5]), kg([70, 5])].map((sets) => ({ key: KEY, sets, settings: BENCH }));
    const model = createMemoryModel(makeHistory([{ cards }]));
    const { best, last } = pastTimesOf(BENCH, model.getPastSets(KEY));
    expect(last?.sets.map(({ weight }) => weight)).toEqual([50]);
    expect(best?.sets.map(({ weight }) => weight)).toEqual([70]);
  });
});

it('a time under another type is neither, and no time at all gives none', () => {
  const other = time('2026-01-02', kg([20, 8]), { type: 'bodyweight' });
  const times = timesOf(BENCH, time('2026-01-01', kg([60, 5])), other);
  expect([said(times.best), said(times.last)]).toEqual([
    ['2026-01-01', '60×5'],
    ['2026-01-01', '60×5'],
  ]);
  expect(timesOf(BENCH, other)).toEqual({ best: null, last: null });
  expect(timesOf(BENCH)).toEqual({ best: null, last: null });
});

describe('what a card starts with', () => {
  const LIBRARY = [{ weight: 40, reps: 12 }];
  let next = 0;
  const start = (past: ReturnType<typeof timesOf>) =>
    startSets(
      {
        past,
        library: LIBRARY.map((set) => ({ ...EMPTY_SET_VALUES, ...set, weightUnit: 'kg' as const })),
      },
      () => testUuid((next += 1)),
    );
  const numbers = (sets: readonly SetValues[]) =>
    sets.map(({ weight, weightUnit, reps }) => [weight, weightUnit, reps]);

  it('is the done sets of the best time in their order, then of the last, then the library', () => {
    const strong = time('2026-01-01', [
      { weight: 80, reps: 5 },
      { weight: 999, reps: 5, doneAt: null },
      { weight: 100, reps: 5 },
    ]);
    expect(numbers(start(timesOf(BENCH, strong, time('2026-01-03', kg([90, 8])))))).toEqual([
      [80, 'kg', 5],
      [100, 'kg', 5],
    ]);
    const { last } = timesOf(BENCH, time('2026-01-03', kg([90, 8])));
    expect(numbers(start({ best: null, last }))).toEqual([[90, 'kg', 8]]);
    expect(numbers(start(timesOf(BENCH)))).toEqual([[40, 'kg', 12]]);
  });

  it('is read in the units of the exercise and rounded once, to its step', () => {
    const past = timesOf(BENCH, time('2026-01-01', kg([100, 5], [102.5, 5], [101.3, 5])));
    const inUnit = (settings: Parameters<typeof makeExercise>[0]) =>
      setsAsRecorded(makeExercise(settings), start(past), makeSettings()).map(
        ({ weight }) => weight,
      );
    // The examples of requirements 3.2 «Единицы»: a step of 5 lb.
    expect(inUnit({ weightUnit: 'lb', equipment: 'barbell' })).toEqual([220, 225, 225]);
    // In its own unit a number stays as it was recorded, whatever the step is now.
    expect(inUnit({ weightUnit: 'kg', equipment: 'barbell' })).toEqual([100, 102.5, 101.3]);
  });
});

it('the sets stand at their places, with none where one was not done', () => {
  const { last } = timesOf(BENCH, {
    day: '2026-01-01',
    sets: [
      { weight: 1, reps: 1, doneAt: null },
      { weight: 80, reps: 5 },
      null,
      { weight: 90, reps: 5 },
      { weight: 1, reps: 1, doneAt: null },
    ],
  });
  expect(setsInPlaces(last?.sets ?? []).map((set) => set?.weight ?? null)).toEqual([
    null,
    80,
    null,
    90,
  ]);
  expect(setsInPlaces([])).toEqual([]);
});
