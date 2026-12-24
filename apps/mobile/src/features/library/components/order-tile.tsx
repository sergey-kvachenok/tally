import type { Group } from '@tally/shared/exercise';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { memo } from 'react';

import { Tile } from '@/components/ui';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { useGroupName } from '../hooks/use-group-name';
import { isSameGroup } from '../lib/same-group';
import { GroupPicture } from './group-picture';

type Props = { readonly group: Group; readonly isLifted: boolean };

const isSame = (a: Props, b: Props): boolean =>
  isSameGroup(a.group, b.group) && a.isLifted === b.isLifted;

/** A group in the mode «Порядок»: it is dragged, and a tap does nothing. */
export const OrderTile = memo(function OrderTile({ group, isLifted }: Props) {
  useRenderProbe('OrderTile');
  const name = useGroupName()(group);
  return (
    <Tile
      testID={LIBRARY_TEST_ID.group(group.key)}
      name={name}
      accessibilityLabel={name}
      drag={isLifted ? 'lifted' : 'resting'}
    >
      <GroupPicture group={group} size="tile" />
    </Tile>
  );
}, isSame);
