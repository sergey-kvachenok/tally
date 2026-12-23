import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { PlannedSet } from '@tally/shared/model';
import { memo } from 'react';

import { FittedNumber, NO_NUMBER, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useLocale } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import { useNameInUnit } from '../hooks/use-name-in-unit';
import type { SetFieldLook } from '../lib/set-fields';
import { SetColumns } from './set-columns';

type Props = {
  readonly set: PlannedSet;
  readonly index: number;
  readonly looks: readonly SetFieldLook[];
  readonly onOpen: (index: number) => void;
  readonly testID: string;
};

/** A set of the list that is not open: its number and its numbers. A tap opens it. */
export const SetRow = memo(function SetRow({ set, index, looks, onOpen, testID }: Props) {
  useRenderProbe('SetRow');
  const format = useFormatMessage();
  const nameIn = useNameInUnit();
  const locale = useLocale();
  const { theme } = useTheme();
  const { setList, hairline } = theme.layout;
  const values = looks.map(({ field, label, unit, rules }) => {
    const value = set[field];
    return {
      name: nameIn(label, unit),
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
          <FittedNumber
            key={name}
            text={text ?? NO_NUMBER}
            tone={text === null ? 'textSecondary' : 'text'}
          />
        ))}
      />
    </TapArea>
  );
});
