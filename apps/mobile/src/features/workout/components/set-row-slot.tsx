import { memo } from 'react';
import { View } from 'react-native';

import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { selectActiveSetId } from '../lib/feed-selectors';
import { ActiveSetRow } from './active-set-row';
import { RpeRow } from './rpe-row';
import { SetRow } from './set-row';

type Props = { readonly cardId: string; readonly setId: string; readonly index: number };

/** One row of an open card: the active one, or a plain row with its RPE buttons. */
export const SetRowSlot = memo(function SetRowSlot({ cardId, setId, index }: Props) {
  const { theme } = useTheme();
  const active = useAppStore((s) => selectActiveSetId(s) === setId);
  const id = `set-${String(index + 1)}-${cardId}`;
  if (active) return <ActiveSetRow cardId={cardId} setId={setId} testID={`active-${id}`} />;
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <SetRow cardId={cardId} setId={setId} testID={id} />
      <RpeRow cardId={cardId} setId={setId} testID={`rpe-${id}`} />
    </View>
  );
});
