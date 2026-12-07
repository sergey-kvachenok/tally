import { MESSAGE_KEY } from '@tally/shared/i18n';
import { memo } from 'react';
import { View } from 'react-native';

import { Chip, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { RPE_BUTTONS } from '../constants';
import { useWorkoutContext, useWorkoutUi } from '../hooks/workout-ui-store';

type Props = { readonly cardId: string; readonly setId: string; readonly testID: string };

const HALF = RPE_BUTTONS.length / 2;

/** RPE of a done set: ten buttons (two rows of five keep 48 dp each); same value again clears. */
export const RpeRow = memo(function RpeRow({ cardId, setId, testID }: Props) {
  const { theme } = useTheme();
  const format = useFormatMessage();
  const { actions } = useWorkoutContext();
  const open = useWorkoutUi((s) => s.rpeFor === setId);
  const rpe = useAppStore((s) => s.setsById[setId]?.rpe ?? null);
  const setNo = useAppStore((s) => s.setsById[setId]?.setNo ?? 0);
  if (!open) return null;
  const row = (values: readonly number[]) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {values.map((value) => (
        <Chip
          key={value}
          testID={`${testID}-${String(value)}`}
          label={String(value)}
          selected={rpe === value}
          onPress={() => actions.setRpe(cardId, setId, rpe === value ? null : value)}
        />
      ))}
    </View>
  );
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.card,
        padding: theme.spacing.xs,
      }}
    >
      <UiText size="caption" tone="textSecondary">
        {format({ key: MESSAGE_KEY.SetRpeOf, params: { setNo } })}
      </UiText>
      {row(RPE_BUTTONS.slice(0, HALF))}
      {row(RPE_BUTTONS.slice(HALF))}
    </View>
  );
});
