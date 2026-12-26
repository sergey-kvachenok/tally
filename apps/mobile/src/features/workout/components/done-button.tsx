import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';

import { Icon, ICON, TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  /** The set is done already: its numbers are only corrected. */
  readonly isSaving: boolean;
  /** A number of the set is not there yet. */
  readonly isInactive: boolean;
  readonly onPress: () => void;
};

/** «✓ Готово» of the open set, «✓ Сохранить» of one that is done. */
export const DoneButton = ({ isSaving, isInactive, onPress }: Props) => {
  const t = useMessages();
  const label = t(isSaving ? MESSAGE_KEY.Save : MESSAGE_KEY.Done);
  const { theme } = useTheme();
  const { complete } = theme.layout.workout;
  const c = theme.colors;
  const tone = isInactive ? 'textSecondary' : 'onAccentSecondary';
  return (
    <TapArea
      testID={WORKOUT_TEST_ID.Complete}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={isInactive}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: complete.gap,
        minHeight: complete.height,
        marginTop: complete.top,
        marginBottom: complete.bottom,
        borderRadius: complete.radius,
        backgroundColor: isInactive ? c.surfaceRaised : c.accentSecondary,
      }}
    >
      <Icon name={ICON.Check} color={c[tone]} size="mark" />
      <UiText size="mark" weight="bold" tone={tone}>
        {label}
      </UiText>
    </TapArea>
  );
};
