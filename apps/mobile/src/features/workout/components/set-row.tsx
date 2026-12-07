import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { WeightUnit } from '@tally/shared/model';
import { View } from 'react-native';

import { SwipeRow, TapArea, UiText } from '@/components/ui';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { SWIPE_AUTO_CLOSE_MS, SWIPE_OPEN_DP } from '../constants';
import { ROW_STATE, type SetRowView } from '../lib/feed-view';
import { formatNumber, rowColumns } from '../lib/format-value';
import { SetNumber } from './set-number';

type Props = {
  readonly row: SetRowView;
  readonly unit: WeightUnit;
  readonly timed: boolean;
  readonly testID: string;
  readonly onActivate: () => void;
  readonly onDelete: () => void;
  /** Long press: the row's menu (Delete). */
  readonly onMenu: () => void;
  readonly onToggleWarmup: () => void;
  readonly onRpe: () => void;
};

/** A row that is not active: pending (grey placeholders), done (fact, ✓, RPE chip), not done. */
export const SetRow = ({ row, unit, timed, testID, ...on }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const locale = detectLocale();
  const done = row.state === ROW_STATE.Done;
  const notDone = row.state === ROW_STATE.NotDone;
  const values = done ? row.set : row.placeholder;
  const [first, second] = rowColumns(locale, values, unit, timed);
  const tone = done && !row.isWarmup ? 'text' : 'textSecondary';
  const status = done ? t(MESSAGE_KEY.SetDone) : notDone ? t(MESSAGE_KEY.SetNotDone) : '';
  const column = { flex: 1 } as const;
  return (
    <SwipeRow
      actionLabel={t(MESSAGE_KEY.Delete)}
      onAction={on.onDelete}
      testID={`${testID}-swipe`}
      autoCloseMs={SWIPE_AUTO_CLOSE_MS}
      openDistance={SWIPE_OPEN_DP}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: theme.layout.rowHeight,
          backgroundColor: theme.colors.background,
        }}
      >
        <SetNumber
          setNo={row.set.setNo}
          isWarmup={row.isWarmup}
          testID={`${testID}-number`}
          onToggle={on.onToggleWarmup}
        />
        <TapArea
          testID={testID}
          accessibilityLabel={`${first} ${second} ${status}`.trim()}
          onPress={on.onActivate}
          onLongPress={on.onMenu}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
        >
          <UiText
            size="title"
            weight={done ? 'semiBold' : 'medium'}
            tone={tone}
            strike={notDone}
            center
            style={column}
          >
            {first}
          </UiText>
          <UiText
            size="title"
            weight={done ? 'semiBold' : 'medium'}
            tone={tone}
            strike={notDone}
            center
            style={column}
          >
            {second}
          </UiText>
        </TapArea>
        <View style={{ width: theme.layout.checkWidth, alignItems: 'center' }}>
          {done ? (
            <TapArea
              testID={`${testID}-rpe`}
              accessibilityLabel={t(MESSAGE_KEY.SetRpe)}
              onPress={on.onRpe}
              style={{ alignItems: 'center' }}
            >
              <UiText size="caption" weight="semiBold" tone="textSecondary">
                {row.set.rpe === null
                  ? `✓ ${t(MESSAGE_KEY.SetRpe)}`
                  : `✓ ${formatNumber(locale, row.set.rpe)}`}
              </UiText>
            </TapArea>
          ) : null}
        </View>
      </View>
    </SwipeRow>
  );
};
