import type { Group } from '@tally/shared/exercise';
import { exerciseCountMessage } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';

import { ListFold } from '@/components/ui';
import { GroupPicture, useGroupName } from '@/features/library';
import { useFormatMessage } from '@/lib/i18n/use-format-message';

type Props = {
  readonly group: Group;
  readonly count: number;
  readonly isOpen: boolean;
  readonly onToggle: (key: Group['key']) => void;
};

/** A group of the sheet «Добавить упражнение», which folds its exercises. */
export const OfferedGroup = ({ group, count, isOpen, onToggle }: Props) => {
  const format = useFormatMessage();
  const name = useGroupName()(group);
  return (
    <ListFold
      testID={WORKOUT_TEST_ID.group(group.key)}
      sign={<GroupPicture group={group} size="row" />}
      title={name}
      count={count}
      accessibilityLabel={`${name}, ${format(exerciseCountMessage(count))}`}
      isOpen={isOpen}
      onToggle={() => {
        onToggle(group.key);
      }}
    />
  );
};
