import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { SetField } from '@tally/shared/exercise';
import type { SetNumbers } from '@tally/shared/model';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { NumberStepper } from '@/components/number-stepper';
import { Icon, ICON, PART_TEST_ID, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { useNameInUnit } from '../hooks/use-name-in-unit';
import type { SetFieldLook } from '../lib/set-fields';

type Props = {
  readonly set: SetNumbers;
  readonly index: number;
  readonly looks: readonly SetFieldLook[];
  /** False: the change was not made (NumberStepper). */
  readonly onChange: (look: SetFieldLook, value: number | null) => boolean;
  /** A number being typed (NumberStepper). */
  readonly onTyping?: (field: SetField, value: number | null | undefined) => void;
  /** Absent for the only set, which stays. */
  readonly onRemove?: (() => void) | undefined;
  /** Under the numbers, in the same frame. */
  readonly children?: ReactNode;
  readonly testID: string;
};

/** The open set of the list: «Подход N», «Удалить», and a row «− number +» for each number. */
export const OpenSet = ({
  set,
  index,
  looks,
  onChange,
  onTyping,
  onRemove,
  children,
  testID,
}: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const nameIn = useNameInUnit();
  const { theme } = useTheme();
  const { border, hairline, setList } = theme.layout;
  const { open, remove } = setList;
  const c = theme.colors;
  const title = format({ key: MESSAGE_KEY.SetNumber, params: { number: index + 1 } });
  return (
    <View
      testID={testID}
      style={{
        marginVertical: open.vertical,
        marginHorizontal: -open.outside,
        paddingTop: open.top,
        paddingHorizontal: open.side,
        paddingBottom: open.bottom,
        borderWidth: border,
        borderColor: c.text,
        borderRadius: open.radius,
        backgroundColor: c.background,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignContent: 'center',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: open.headMinHeight,
          borderBottomWidth: hairline,
          borderBottomColor: c.line,
        }}
      >
        <UiText size="caption" weight="bold" tone="textSecondary">
          {title}
        </UiText>
        {onRemove === undefined ? null : (
          <TapArea
            testID={PART_TEST_ID.delete(testID)}
            accessibilityLabel={`${t(MESSAGE_KEY.Delete)}: ${title}`}
            onPress={onRemove}
            drawnHeight={theme.type.caption.size * theme.type.caption.line + 2 * remove.padding}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: remove.gap,
              paddingVertical: remove.padding,
              paddingHorizontal: remove.side,
              marginRight: -remove.side,
              borderRadius: remove.radius,
            }}
          >
            <Icon name={ICON.Close} color={c.textSecondary} size="value" />
            <UiText size="caption" weight="semiBold" tone="textSecondary">
              {t(MESSAGE_KEY.Delete)}
            </UiText>
          </TapArea>
        )}
      </View>
      {looks.map((look, at) => (
        <NumberStepper
          key={look.field}
          testID={`${testID}-${look.field}`}
          label={nameIn(look.label, look.unit)}
          rules={look.rules}
          value={set[look.field]}
          onChange={(value) => onChange(look, value)}
          {...(onTyping && {
            onTyping: (value: number | null | undefined) => {
              onTyping(look.field, value);
            },
          })}
          isLast={children === undefined && at === looks.length - 1}
        />
      ))}
      {children}
    </View>
  );
};
