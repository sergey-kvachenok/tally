import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID, type OwnExerciseType } from '@tally/shared/model';
import { View } from 'react-native';

import { ChoiceCard, Section, useCells } from '@/components/ui';
import { TYPE_ICON, TYPE_LABEL } from '@/features/library';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { OWN_TYPES, TYPE_TEXT } from '../constants';

type Props = {
  readonly selected: OwnExerciseType;
  readonly onChoose: (type: OwnExerciseType) => void;
};

/** «Как записывать подход»: a card per type, with examples. */
export const TypeSection = ({ selected, onChoose }: Props) => {
  const t = useMessages();
  const { choiceCards, content } = useTheme().theme.layout;
  const { line, cell } = useCells({
    outside: 2 * content.side,
    gap: choiceCards.gap,
    least: choiceCards.least,
    most: choiceCards.inLine,
    lastLine: 'keeps',
  });
  return (
    <Section title={t(MESSAGE_KEY.ExerciseHowRecorded)}>
      <View style={line}>
        {OWN_TYPES.map((type) => (
          <View key={type} style={cell}>
            <ChoiceCard
              testID={EXERCISE_TEST_ID.type(type)}
              icon={TYPE_ICON[type]}
              name={t(TYPE_TEXT[type].name ?? TYPE_LABEL[type])}
              example={t(TYPE_TEXT[type].example)}
              selected={type === selected}
              onPress={() => {
                onChoose(type);
              }}
            />
          </View>
        ))}
      </View>
    </Section>
  );
};
