import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';

import { PART_TEST_ID, TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { FoldArrow } from './fold-arrow';

type Props = { readonly onPress: () => void };

/** «Свернуть» under the spread sets. */
export const FoldButton = ({ onPress }: Props) => {
  const t = useMessages();
  const { fold } = useTheme().theme.layout.workout;
  const label = t(MESSAGE_KEY.Fold);
  return (
    <TapArea
      testID={PART_TEST_ID.toggle(WORKOUT_TEST_ID.Rows)}
      accessibilityLabel={label}
      accessibilityState={{ expanded: true }}
      onPress={onPress}
      drawnHeight={fold.height}
      style={{
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: fold.gap,
        marginTop: fold.top,
        marginBottom: fold.bottom,
        paddingLeft: fold.left,
        paddingRight: fold.right,
      }}
    >
      <UiText size="caption" weight="bold" tone="textSecondary">
        {label}
      </UiText>
      <FoldArrow isOpen tone="textSecondary" />
    </TapArea>
  );
};
