import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { PlannedSet, WeightUnit } from '@tally/shared/model';
import { memo } from 'react';

import { NO_NUMBER, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useLocale, useMessages } from '@/lib/i18n/use-messages';
import { WEIGHT_UNIT_LABEL } from '@/lib/i18n/unit-labels';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import type { SetFieldLook } from '../lib/set-fields';
import { SetColumns } from './set-columns';

type Props = {
  readonly set: PlannedSet;
  readonly index: number;
  readonly looks: readonly SetFieldLook[];
  readonly weightUnit: WeightUnit;
  readonly onOpen: (index: number) => void;
  readonly testID: string;
};

/** A set of the list that is not open: its number and its numbers. A tap opens it. */
export const SetRow = memo(function SetRow({
  set,
  index,
  looks,
  weightUnit,
  onOpen,
  testID,
}: Props) {
  useRenderProbe('SetRow');
  const t = useMessages();
  const format = useFormatMessage();
  const locale = useLocale();
  const { theme } = useTheme();
  const { setList, hairline } = theme.layout;
  const values = looks.map(({ field, label, rules }) => {
    const value = set[field];
    return {
      name: format({ key: label, params: { unit: t(WEIGHT_UNIT_LABEL[weightUnit]) } }),
      text: value === null ? null : rules.kind.format(locale, value),
    };
  });
  const said = values.map(({ name, text }) => `${name} ${text ?? NO_NUMBER}`).join('; ');
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={`${format({ key: MESSAGE_KEY.SetNumber, params: { number: index + 1 } })}: ${said}`}
      accessibilityState={{ expanded: false }}
      onPress={() => {
        onOpen(index);
      }}
      style={{ borderBottomWidth: hairline, borderBottomColor: theme.colors.line }}
    >
      <SetColumns
        minHeight={setList.rowMinHeight - hairline}
        first={
          <UiText size="caption" weight="bold" tone="textSecondary">
            {String(index + 1)}
          </UiText>
        }
        cells={values.map(({ name, text }) => (
          <UiText
            key={name}
            size="setNumber"
            weight="heading"
            tone={text === null ? 'textSecondary' : 'text'}
          >
            {text ?? NO_NUMBER}
          </UiText>
        ))}
      />
    </TapArea>
  );
});
