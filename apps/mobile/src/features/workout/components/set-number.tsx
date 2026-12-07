import { MESSAGE_KEY } from '@tally/shared/i18n';
import { SET_TYPE } from '@tally/shared/model';
import { memo, useCallback } from 'react';
import { View } from 'react-native';

import { TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useWorkoutContext } from '../hooks/workout-ui-store';

type Props = { readonly cardId: string; readonly setId: string; readonly testID: string };

/** The first column of a row: its number, or the grey "разм." (warm-up) chip; a tap toggles the type. */
export const SetNumber = memo(function SetNumber({ cardId, setId, testID }: Props) {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const { actions } = useWorkoutContext();
  const setNo = useAppStore((s) => s.setsById[setId]?.setNo ?? 0);
  const isWarmup = useAppStore((s) => s.setsById[setId]?.setType === SET_TYPE.Warmup);
  const toggle = useCallback(() => actions.toggleWarmup(cardId, setId), [actions, cardId, setId]);
  const label = `${format({ key: MESSAGE_KEY.SetNumber, params: { setNo } })}${isWarmup ? `, ${t(MESSAGE_KEY.SetWarmupChip)}` : ''}`;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      onPress={toggle}
      style={{ width: theme.layout.setNumberWidth, alignItems: 'center' }}
    >
      {isWarmup ? (
        <View
          style={{
            backgroundColor: theme.colors.surfaceRaised,
            borderRadius: theme.radii.chip,
            paddingHorizontal: theme.spacing.xs,
          }}
        >
          <UiText size="caption" weight="semiBold" tone="textSecondary">
            {t(MESSAGE_KEY.SetWarmupChip)}
          </UiText>
        </View>
      ) : (
        <UiText size="label" weight="semiBold" tone="textSecondary">
          {String(setNo)}
        </UiText>
      )}
    </TapArea>
  );
});
