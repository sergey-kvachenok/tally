import { groupName, MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID } from '@tally/shared/model';

import { ICON, InfoBox } from '@/components/ui';
import type { InArchive } from '@/features/library';
import { useFormatMessage } from '@/lib/i18n/use-format-message';

/** Why the form is only looked at: the exercise is in the archive, by itself or with its group. */
export const ArchivedHint = ({ inArchive }: { readonly inArchive: InArchive }) => {
  const format = useFormatMessage();
  return (
    <InfoBox
      testID={EXERCISE_TEST_ID.Archived}
      icon={ICON.Box}
      text={format(
        inArchive.kind === 'group'
          ? {
              key: MESSAGE_KEY.ExerciseGroupArchivedHint,
              params: { name: groupName(inArchive.group) },
            }
          : { key: MESSAGE_KEY.ExerciseArchivedHint },
      )}
    />
  );
};
