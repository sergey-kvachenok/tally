import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, DEFAULT_REST_SEC, WEIGHT_UNIT } from '@tally/shared/model';
import { router } from 'expo-router';

import { PrimaryButton } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { dispatchCommand } from '@/lib/store/dispatcher-registry';
import { selectSettings, selectWorkout } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';

/**
 * Until "Today" lands (S3.3): continue the running workout, or start an empty one
 * (StartWorkout with the settings' unit and rest) and open it.
 */
export const WorkoutEntry = () => {
  const t = useMessages();
  const workout = useAppStore(selectWorkout);
  const settings = useAppStore(selectSettings);
  if (workout !== null) {
    return (
      <PrimaryButton
        label={t(MESSAGE_KEY.WorkoutContinue)}
        testID="workout-continue"
        onPress={() => {
          router.push(APP_ROUTES.workout(workout.id));
        }}
      />
    );
  }
  const start = () => {
    const result = dispatchCommand({
      kind: COMMAND_KIND.StartWorkout,
      source: COMMAND_SOURCE.Ui,
      payload: ({ newId, now }) => ({
        workoutId: newId(),
        templateId: null,
        templateVersionId: null,
        programRoundItemId: null,
        startedAt: now,
        defaultRestSec: settings?.defaultRestSec ?? DEFAULT_REST_SEC,
        displayUnit: settings?.displayUnit ?? WEIGHT_UNIT.Kg,
      }),
    });
    if (result.ok && result.command.kind === COMMAND_KIND.StartWorkout) {
      router.push(APP_ROUTES.workout(result.command.payload.workoutId));
    }
  };
  return (
    <PrimaryButton
      label={t(MESSAGE_KEY.WorkoutStartEmpty)}
      testID="workout-start-empty"
      onPress={start}
    />
  );
};
