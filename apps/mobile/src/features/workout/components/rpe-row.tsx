import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { WorkoutSet } from '@tally/shared/model';
import { View } from 'react-native';

import { Chip, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

import { RPE_BUTTONS } from '../constants';

type Props = {
  readonly set: WorkoutSet;
  readonly testID: string;
  /** null = the RPE chosen again: cleared. */
  readonly onPick: (rpe: number | null) => void;
};

const HALF = RPE_BUTTONS.length / 2;

/** RPE of a done set: ten buttons (two rows of five keep 48 dp each); 10 = to failure. */
export const RpeRow = ({ set, testID, onPick }: Props) => {
  const { theme } = useTheme();
  const format = useFormatMessage();
  const row = (values: readonly number[]) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {values.map((rpe) => (
        <Chip
          key={rpe}
          testID={`${testID}-${String(rpe)}`}
          label={String(rpe)}
          selected={set.rpe === rpe}
          onPress={() => {
            onPick(set.rpe === rpe ? null : rpe);
          }}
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
        {format({ key: MESSAGE_KEY.SetRpeOf, params: { setNo: set.setNo } })}
      </UiText>
      {row(RPE_BUTTONS.slice(0, HALF))}
      {row(RPE_BUTTONS.slice(HALF))}
    </View>
  );
};
