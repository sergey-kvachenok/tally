import { groupOf } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID, type GroupFields, type GroupKey } from '@tally/shared/model';
import { View } from 'react-native';

import { PictureChoice, Section, useCells } from '@/components/ui';
import { GroupPicture, useGroupName, useGroups } from '@/features/library';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly selected: GroupFields;
  readonly onChoose: (group: GroupKey) => void;
};

/** «Группа»: the pictures of the groups outside the archive; the chosen one's name is in the title. */
export const GroupSection = ({ selected, onChoose }: Props) => {
  const t = useMessages();
  const nameOf = useGroupName();
  const groups = useGroups();
  const chosen = groupOf(groups, selected);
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
      value={chosen === null ? t(MESSAGE_KEY.GroupNotChosen) : nameOf(chosen)}
    >
      <View style={line}>
        {groups
          .filter(({ isArchived }) => !isArchived)
          .map((group) => (
            <View key={group.key} style={cell}>
              <PictureChoice
                testID={EXERCISE_TEST_ID.group(group.key)}
                label={nameOf(group)}
                selected={group === chosen}
                onPress={() => {
                  onChoose(group.key);
                }}
              >
                <GroupPicture group={group} size="choice" />
              </PictureChoice>
            </View>
          ))}
      </View>
    </Section>
  );
};
