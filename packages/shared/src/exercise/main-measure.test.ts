import { describe, expect, it } from 'vitest';

import { cardioFlagsOf } from '../model/cardio-fields';
import type { SetValues } from '../model/exercise';
import { mainMeasureOf, strongestOf } from './main-measure';
import { EMPTY_SET_VALUES } from './set-editor';

const set = (values: Partial<SetValues>): SetValues => ({ ...EMPTY_SET_VALUES, ...values });
const kg = (weight: number, reps: number | null) => set({ weight, weightUnit: 'kg', reps });
const lb = (weight: number, reps: number | null) => set({ weight, weightUnit: 'lb', reps });
const of = (type: 'weight_reps' | 'bodyweight' | 'time') => ({ ...cardioFlagsOf([]), type });
const BENCH = of('weight_reps');
const run = (recordsDistance: boolean) => ({
  ...cardioFlagsOf(recordsDistance ? ['distance', 'time'] : ['time']),
  type: 'cardio' as const,
});

// The measures and their examples: requirements 7.3 «Мера упражнения».
describe('the main measure', () => {
  it('of weight and repetitions is the estimated maximum, in kilograms', () => {
    expect(mainMeasureOf(BENCH, kg(100, 5))).toBeCloseTo(116.667, 3);
    expect(mainMeasureOf(BENCH, kg(90, 8))).toBeCloseTo(114, 9);
    expect(mainMeasureOf(BENCH, lb(220, 5))).toBeCloseTo(116.422, 3);
    expect(mainMeasureOf(BENCH, kg(0, 5))).toBe(0);
  });

  it('is the same number for sets that are as strong', () => {
    expect(mainMeasureOf(BENCH, kg(90, 10))).toBe(mainMeasureOf(BENCH, kg(100, 6)));
    expect(mainMeasureOf(BENCH, kg(75, 18))).toBe(mainMeasureOf(BENCH, kg(100, 6)));
  });

  it('of the body, of a time and of cardio is the repetitions, the time and the distance', () => {
    const added = set({ weight: 20, weightUnit: 'kg', reps: 8 });
    expect(mainMeasureOf(of('bodyweight'), added)).toBe(8);
    expect(mainMeasureOf(of('time'), set({ timeSec: 90 }))).toBe(90);
    const mile = set({ distance: 1, distanceUnit: 'mi', timeSec: 600 });
    expect(mainMeasureOf(run(true), mile)).toBeCloseTo(1.609_344, 9);
  });

  it('is none of a set without its number, and of cardio that records no distance now', () => {
    expect(mainMeasureOf(BENCH, kg(100, null))).toBeNull();
    expect(mainMeasureOf(BENCH, set({ reps: 5 }))).toBeNull();
    const five = set({ distance: 5, distanceUnit: 'km', timeSec: 1500 });
    expect(mainMeasureOf(run(false), five)).toBeNull();
  });

  it('of a list is that of the strongest that counts', () => {
    expect(strongestOf(BENCH, [kg(90, 8), kg(120, null), kg(100, 5), kg(60, 12)])).toBeCloseTo(
      116.667,
      3,
    );
    expect(strongestOf(BENCH, [kg(120, null)])).toBeNull();
    expect(strongestOf(BENCH, [])).toBeNull();
  });
});
