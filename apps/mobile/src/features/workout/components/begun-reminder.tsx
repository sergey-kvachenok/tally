import { begunMessage, MESSAGE_KEY } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { View } from 'react-native';

import { Icon, ICON, LabelBox, SmallAction, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useAppRows } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useCardName } from '../hooks/use-card';
import { progressOf } from '../lib/read-workout';
import { readSets } from '../lib/read-workout';

type Props = { readonly id: string; readonly onOpen: (id: string) => void };

/** Before «Готово»: another exercise is begun and not finished, and the way to it (requirements 5.2). */
export const BegunReminder = ({ id, onOpen }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const { theme } = useTheme();
  const { begun } = theme.layout.workout;
  const name = useCardName(id);
  const sets = useAppRows((state) => readSets(state, id));
  const open = t(MESSAGE_KEY.Open);
  return (
    <View
      testID={WORKOUT_TEST_ID.Begun}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: begun.gap,
        marginTop: begun.top,
        marginBottom: begun.bottom,
        paddingVertical: begun.vertical,
        paddingHorizontal: begun.side,
        borderWidth: theme.layout.border,
        borderStyle: 'dashed',
        borderColor: theme.colors.line,
        borderRadius: begun.radius,
      }}
    >
      <LabelBox least={begun.labelLeast}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: begun.gap }}>
          {/* In a view of its own the text alone gives way. */}
          <View>
            <Icon name={ICON.History} color={theme.colors.textSecondary} size="value" />
          </View>
          <UiText size="notice" weight="semiBold" tone="textSecondary" style={{ flexShrink: 1 }}>
            {format(begunMessage(name, progressOf(sets)))}
          </UiText>
        </View>
      </LabelBox>
      <SmallAction
        testID={WORKOUT_TEST_ID.OpenBegun}
        label={open}
        accessibilityLabel={`${open}: ${name}`}
        onPress={() => {
          onOpen(id);
        }}
      />
    </View>
  );
};
