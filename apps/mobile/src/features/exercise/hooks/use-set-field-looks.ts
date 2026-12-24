import { type Recording, resolveSettings, type SettingDefaults } from '@tally/shared/exercise';
import type { ExerciseSettings } from '@tally/shared/model';
import { useMemo } from 'react';

import { type SetFieldLook, setFieldLooks, type SetUnits } from '../lib/set-fields';

/** The numbers of sets in their units; the same list until what they show or their units change. */
export const useSetLooks = (
  { type, recordsDistance, recordsTime, recordsReps }: Recording,
  { weightUnit, weightStep, distanceUnit }: SetUnits,
): readonly SetFieldLook[] =>
  useMemo(
    () =>
      setFieldLooks(
        { type, recordsDistance, recordsTime, recordsReps },
        { weightUnit, weightStep, distanceUnit },
      ),
    [type, recordsDistance, recordsTime, recordsReps, weightUnit, weightStep, distanceUnit],
  );

/** The numbers of the exercise's sets in the library. */
export const useSetFieldLooks = (
  exercise: ExerciseSettings & Recording,
  defaults: SettingDefaults,
): readonly SetFieldLook[] => useSetLooks(exercise, resolveSettings(exercise, defaults));
