import { WorkoutScreen } from '@/features/workout';

/** The active workout, full screen without the tab bar (APP_ROUTES.workout). */
export default function WorkoutRoute() {
  return <WorkoutScreen testID="screen-workout" />;
}
