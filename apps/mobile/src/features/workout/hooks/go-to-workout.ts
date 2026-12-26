import { APP_ROUTES } from '@tally/shared/model';
import { router } from 'expo-router';

/** Opens the running workout. */
export const goToWorkout = (): void => {
  router.push(APP_ROUTES.workout());
};
