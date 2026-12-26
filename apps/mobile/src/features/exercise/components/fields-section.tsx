import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import {
  CARDIO_FIELD,
  type CardioField,
  cardioFieldsOf,
  type CardioFlags,
  EXERCISE_TEST_ID,
} from '@tally/shared/model';

import { ChoiceChips, Section } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

const FIELD_LABEL: Readonly<Record<CardioField, MessageKey>> = {
  [CARDIO_FIELD.Distance]: MESSAGE_KEY.FieldDistance,
  [CARDIO_FIELD.Time]: MESSAGE_KEY.SetTime,
  [CARDIO_FIELD.Reps]: MESSAGE_KEY.SetReps,
};

type Props = {
  readonly fields: readonly CardioField[];
  readonly recorded: CardioFlags;
  readonly onToggle: (field: CardioField) => void;
};

/** «Что записывать»: what a set of a cardio exercise records, one field or several. */
export const FieldsSection = ({ fields, recorded, onToggle }: Props) => {
  const t = useMessages();
  return (
    <Section title={t(MESSAGE_KEY.ExerciseWhatRecorded)}>
      <ChoiceChips
        testID={EXERCISE_TEST_ID.Fields}
        place="section"
        choices={fields.map((value) => ({
          value,
          label: t(FIELD_LABEL[value]),
        }))}
        selected={cardioFieldsOf(recorded)}
        onChoose={onToggle}
      />
    </Section>
  );
};
