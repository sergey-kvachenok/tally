import { type Recording, resolveSettings, type SettingDefaults } from '@tally/shared/exercise';
import type { ExerciseSettings } from '@tally/shared/model';
import { useMemo } from 'react';

import { type SetFieldLook, setFieldLooks } from '../lib/set-fields';

/** The numbers of the exercise's sets; the same list until what they show or their units change. */
export const useSetFieldLooks = (
  exercise: ExerciseSettings & Recording,
  defaults: SettingDefaults,
): readonly SetFieldLook[] => {
  const { type, recordsDistance, recordsTime, recordsReps } = exercise;
  const { weightUnit, weightStep, distanceUnit } = resolveSettings(exercise, defaults);
  return useMemo(
    () =>
      setFieldLooks(
        { type, recordsDistance, recordsTime, recordsReps },
        { weightUnit, weightStep, distanceUnit },
      ),
    [type, recordsDistance, recordsTime, recordsReps, weightUnit, weightStep, distanceUnit],
  );
};
