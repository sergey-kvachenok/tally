import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID, type ExerciseType } from '@tally/shared/model';

import { ChoiceCards, Section } from '@/components/ui';
import { TYPE_ICON, TYPE_LABEL } from '@/features/library';
import { useMessages } from '@/lib/i18n/use-messages';

import { TYPE_TEXT } from '../constants';

type Props = {
  readonly types: readonly ExerciseType[];
  readonly selected: ExerciseType;
  readonly onChoose: (type: ExerciseType) => void;
};

/** «Как записывать подход»: a card per type, with examples. */
export const TypeSection = ({ types, selected, onChoose }: Props) => {
  const t = useMessages();
  return (
    <Section title={t(MESSAGE_KEY.ExerciseHowRecorded)}>
      <ChoiceCards
        choices={types.map((type) => ({
          value: type,
          testID: EXERCISE_TEST_ID.type(type),
          icon: TYPE_ICON[type],
          name: t(TYPE_TEXT[type].name ?? TYPE_LABEL[type]),
          example: t(TYPE_TEXT[type].example),
        }))}
        selected={selected}
        onChoose={onChoose}
      />
    </Section>
  );
};
