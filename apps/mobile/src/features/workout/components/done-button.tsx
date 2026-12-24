import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';

import { Icon, ICON, TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  /** A number of the set is not there yet. */
  readonly isInactive: boolean;
  readonly onPress: () => void;
};

/** «✓ Готово» of the open set. */
export const DoneButton = ({ isInactive, onPress }: Props) => {
  const t = useMessages();
  const { theme } = useTheme();
  const { complete } = theme.layout.workout;
  const c = theme.colors;
  const tone = isInactive ? 'textSecondary' : 'onAccentSecondary';
  return (
    <TapArea
      testID={WORKOUT_TEST_ID.Complete}
      accessibilityLabel={t(MESSAGE_KEY.Done)}
      onPress={onPress}
      disabled={isInactive}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: complete.gap,
        minHeight: complete.height,
        marginTop: complete.top,
        marginBottom: complete.bottom,
        borderWidth: theme.layout.border,
        borderColor: isInactive ? c.line : c.text,
        borderRadius: complete.radius,
        backgroundColor: isInactive ? c.surfaceRaised : c.accentSecondary,
      }}
    >
      <Icon name={ICON.Check} color={c[tone]} size="mark" />
      <UiText size="mark" weight="bold" tone={tone}>
        {t(MESSAGE_KEY.Done)}
      </UiText>
    </TapArea>
  );
};
