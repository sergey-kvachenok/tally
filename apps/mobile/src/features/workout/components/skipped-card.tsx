import { MESSAGE_KEY } from '@tally/shared/i18n';
import { memo, useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { TextButton, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useAppStoreShallow } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useWorkoutContext } from '../hooks/workout-ui-store';
import { selectCardMeta } from '../lib/feed-selectors';
import { cardTitle } from './card-title';

/** A skipped card: grey, at the end of the feed, with "Bring back". */
export const SkippedCard = memo(function SkippedCard({ cardId }: { readonly cardId: string }) {
  const { theme } = useTheme();
  const t = useMessages();
  const { actions } = useWorkoutContext();
  const meta = useAppStoreShallow(useMemo(() => selectCardMeta(cardId), [cardId]));
  const unskip = useCallback(() => actions.unskip(cardId), [actions, cardId]);
  return (
    <View
      testID={`card-${cardId}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: theme.touch.actionDp,
        borderRadius: theme.radii.card,
        borderWidth: theme.layout.hairline,
        borderStyle: 'dashed',
        borderColor: theme.colors.line,
        paddingLeft: theme.spacing.md,
      }}
    >
      <UiText size="body" weight="medium" tone="textSecondary" style={{ flex: 1 }}>
        {cardTitle(meta)}
      </UiText>
      <TextButton
        label={t(MESSAGE_KEY.BringBack)}
        tone="text"
        testID={`card-unskip-${cardId}`}
        onPress={unskip}
      />
    </View>
  );
});
