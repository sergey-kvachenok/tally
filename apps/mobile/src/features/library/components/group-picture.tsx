import { CARDIO_LIST, type Group } from '@tally/shared/exercise';
import { EXERCISE_TYPE, isMuscleGroup, startOfText } from '@tally/shared/model';

import { Icon, ICON, Letters } from '@/components/ui';
import type { Theme } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

import { GROUP_LETTERS, TYPE_ICON } from '../constants';
import { GroupFigure } from './group-figure';

type Props = {
  readonly group: Group;
  readonly size: keyof Theme['layout']['figure'];
};

/**
 * How a group looks: a muscle group is a figure, the user's own one is the first letters of its name,
 * and the lists of what is in no group have the sign of their type or of all.
 */
export const GroupPicture = ({ group, size }: Props) => {
  const { theme } = useTheme();
  const { key, ownName } = group;
  if (isMuscleGroup(key)) return <GroupFigure group={key} size={size} />;
  if (ownName !== null)
    return <Letters letters={startOfText(ownName, GROUP_LETTERS)} size={size} />;
  return (
    <Icon
      name={group === CARDIO_LIST ? TYPE_ICON[EXERCISE_TYPE.Cardio] : ICON.Squares}
      color={theme.colors.textSecondary}
    />
  );
};
