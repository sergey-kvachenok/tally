import { MESSAGE_KEY } from '@tally/shared/i18n';
import { View } from 'react-native';

import { TextButton, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { CardView } from '../lib/feed-view';
import type { FeedUi } from './feed-ui';

/** A skipped card: grey, at the end of the feed, with "Bring back". */
export const SkippedCard = ({ view, ui }: { readonly view: CardView; readonly ui: FeedUi }) => {
  const { theme } = useTheme();
  const t = useMessages();
  return (
    <View
      testID={`card-${view.card.id}`}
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
        {view.title}
      </UiText>
      <TextButton
        label={t(MESSAGE_KEY.BringBack)}
        tone="text"
        testID={`card-unskip-${view.card.id}`}
        onPress={() => ui.actions.unskip(view)}
      />
    </View>
  );
};
