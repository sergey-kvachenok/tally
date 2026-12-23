import { weightIn } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { PlannedSet, SetValues, WeightUnit } from '@tally/shared/model';
import { View } from 'react-native';

import { NumberStepper } from '@/components/number-stepper';
import { Icon, ICON, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { WEIGHT_UNIT_LABEL } from '@/lib/i18n/unit-labels';
import { useTheme } from '@/lib/theme/use-theme';

import type { SetFieldLook } from '../lib/set-fields';

type Props = {
  readonly set: PlannedSet;
  readonly index: number;
  readonly looks: readonly SetFieldLook[];
  readonly weightUnit: WeightUnit;
  readonly onChange: (index: number, values: Partial<SetValues>) => void;
  /** Absent for the only set, which stays. */
  readonly onRemove: (() => void) | undefined;
  readonly testID: string;
};

/** The open set of the list: «Подход N», «Удалить», and a row «− number +» for each number. */
export const OpenSet = ({ set, index, looks, weightUnit, onChange, onRemove, testID }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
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
        paddingHorizontal: open.side,
        borderWidth: border,
        borderColor: c.text,
        borderRadius: open.radius,
        backgroundColor: c.surface,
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
            testID={`${testID}-delete`}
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
      {looks.map(({ field, label, rules }, at) => (
        <NumberStepper
          key={field}
          testID={`${testID}-${field}`}
          label={format({ key: label, params: { unit: t(WEIGHT_UNIT_LABEL[weightUnit]) } })}
          rules={rules}
          value={set[field]}
          onChange={(value) => {
            onChange(index, field === 'weight' ? weightIn(value, weightUnit) : { [field]: value });
          }}
          isLast={at === looks.length - 1}
        />
      ))}
    </View>
  );
};
