import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID, type MuscleGroup } from '@tally/shared/model';
import { View } from 'react-native';

import { PictureChoice, Section, useCells } from '@/components/ui';
import { GROUP_LABEL, GroupFigure, MUSCLE_GROUPS } from '@/features/library';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly selected: MuscleGroup | null;
  readonly onChoose: (group: MuscleGroup) => void;
};

/** «Группа»: the figures of the groups; the chosen one's name is in the title. */
export const GroupSection = ({ selected, onChoose }: Props) => {
  const t = useMessages();
  const { pictures, content } = useTheme().theme.layout;
  const { line, cell } = useCells({
    outside: 2 * content.side,
    gap: pictures.gap,
    least: pictures.least,
    most: pictures.inLine,
    lastLine: 'keeps',
  });
  return (
    <Section
      title={t(MESSAGE_KEY.Group)}
      value={t(selected === null ? MESSAGE_KEY.GroupNotChosen : GROUP_LABEL[selected])}
    >
      <View style={line}>
        {MUSCLE_GROUPS.map((group) => (
          <View key={group} style={cell}>
            <PictureChoice
              testID={EXERCISE_TEST_ID.group(group)}
              label={t(GROUP_LABEL[group])}
              selected={group === selected}
              onPress={() => {
                onChoose(group);
              }}
            >
              <GroupFigure group={group} size="choice" />
            </PictureChoice>
          </View>
        ))}
      </View>
    </Section>
  );
};
