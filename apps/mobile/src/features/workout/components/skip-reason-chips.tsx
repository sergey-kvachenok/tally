import { MESSAGE_KEY } from '@tally/shared/i18n';
import { SKIP_REASON, type SkipReason } from '@tally/shared/model';
import { View } from 'react-native';

import { Chip } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { SKIP_REASONS } from '../constants';

const LABEL = {
  [SKIP_REASON.Busy]: MESSAGE_KEY.SkipReasonBusy,
  [SKIP_REASON.Pain]: MESSAGE_KEY.SkipReasonPain,
  [SKIP_REASON.NoTime]: MESSAGE_KEY.SkipReasonNoTime,
} as const;

type Props = { readonly onPick: (reason: SkipReason) => void; readonly picked: SkipReason | null };

/** The reason chips of the "Skipped · Undo" toast; a reason is optional. */
export const SkipReasonChips = ({ onPick, picked }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.xs }}>
      {SKIP_REASONS.map((reason) => (
        <Chip
          key={reason}
          testID={`skip-reason-${reason}`}
          label={t(LABEL[reason])}
          selected={picked === reason}
          onToast
          onPress={() => {
            onPick(reason);
          }}
        />
      ))}
    </View>
  );
};
