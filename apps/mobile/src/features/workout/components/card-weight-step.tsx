import { WORKOUT_TEST_ID, type WorkoutExercise } from '@tally/shared/model';

import { WeightStepRow } from '@/features/exercise';

import { useWeightStep } from '../hooks/use-weight-step';

type Props = { readonly card: WorkoutExercise };

/** «Шаг веса» in the open set of a workout (requirements 5.2): of this card only. */
export const CardWeightStep = ({ card }: Props) => {
  const { isOpen, toggle, change } = useWeightStep(card.id);
  return (
    <WeightStepRow
      testID={WORKOUT_TEST_ID.WeightStep}
      steps={card}
      isOpen={isOpen}
      onToggle={toggle}
      onChange={change}
    />
  );
};
