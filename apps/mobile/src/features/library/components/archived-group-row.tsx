import type { Group } from '@tally/shared/exercise';
import { exerciseCountMessage } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { memo, useCallback } from 'react';

import { ListRow } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { useGroupGestures } from '../hooks/use-group-gestures';
import { useGroupName } from '../hooks/use-group-name';
import { isSameGroup } from '../lib/same-group';
import { GroupPicture } from './group-picture';
import { ReturnButton } from './return-button';

type Props = {
  readonly group: Group;
  /** How many exercises are in the archive with it. */
  readonly count: number;
  readonly isLast: boolean;
};

const isSame = (a: Props, b: Props): boolean =>
  isSameGroup(a.group, b.group) && a.count === b.count && a.isLast === b.isLast;

/** A group in «Архив»: a tap opens it to look at it, «Вернуть» brings it back. */
export const ArchivedGroupRow = memo(function ArchivedGroupRow({ group, count, isLast }: Props) {
  useRenderProbe('ArchivedGroupRow');
  const format = useFormatMessage();
  const nameOf = useGroupName();
  const { bringBack } = useGroupGestures();
  const { key } = group;
  const open = useCallback(() => {
    router.push(APP_ROUTES.libraryGroup(key));
  }, [key]);
  const name = nameOf(group);
  const note = format(exerciseCountMessage(count));
  return (
    <ListRow
      testID={LIBRARY_TEST_ID.archivedGroup(key)}
      sign={<GroupPicture group={group} size="row" />}
      title={name}
      note={note}
      isMuted
      isLast={isLast}
      accessibilityLabel={`${name}, ${note}`}
      onPress={open}
      aside={
        <ReturnButton
          testID={LIBRARY_TEST_ID.returnGroup(key)}
          name={name}
          onPress={() => {
            bringBack(key);
          }}
        />
      }
    />
  );
}, isSame);
