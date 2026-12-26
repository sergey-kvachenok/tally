import { useFocusEffect } from 'expo-router';

type Props = {
  /** A stable function: it is called once. */
  readonly onLeave: () => void;
};

/** In place of the workout once none runs: it was finished or cancelled, or there was none to open. */
export const WorkoutOver = ({ onLeave }: Props) => {
  useFocusEffect(onLeave);
  return null;
};
