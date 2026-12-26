import { memo } from 'react';
import { View } from 'react-native';

import { FittedNumber, NO_NUMBER, TapArea, UiText } from '@/components/ui';
import { useLocale } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import { useNameInUnit } from '../hooks/use-name-in-unit';
import { useSetTitle } from '../hooks/use-set-title';
import type { ListedSet, SetFieldLook } from '../lib/set-fields';
import { SetCheck } from './set-check';
import { SetColumns } from './set-columns';

type Props = {
  readonly set: ListedSet;
  readonly index: number;
  readonly looks: readonly SetFieldLook[];
  readonly isDone: boolean;
  readonly onOpen: (index: number) => void;
  readonly testID: string;
};

/** A set of the list that is not open: its number and its numbers. A tap opens it, unless it is done. */
export const SetRow = memo(function SetRow({ set, index, looks, isDone, onOpen, testID }: Props) {
  useRenderProbe('SetRow');
  const titleOf = useSetTitle();
  const nameIn = useNameInUnit();
  const locale = useLocale();
  const { theme } = useTheme();
  const { setList, hairline } = theme.layout;
  const c = theme.colors;
  const values = looks.map(({ field, label, unit, rules }) => {
    const value = set[field];
    return {
      name: nameIn(label, unit),
      text: value === null ? null : rules.kind.format(locale, value),
    };
  });
  const said = `${titleOf(index, isDone)}: ${values.map(({ name, text }) => `${name} ${text ?? NO_NUMBER}`).join('; ')}`;
  const line = { borderBottomWidth: hairline, borderBottomColor: c.line };
  const columns = (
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
          tone={isDone || text === null ? 'textSecondary' : 'text'}
        />
      ))}
      end={isDone ? <SetCheck /> : null}
    />
  );
  if (isDone)
    return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={said}
        style={[line, { backgroundColor: c.surface }]}
      >
        {columns}
      </View>
    );
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={said}
      accessibilityState={{ expanded: false }}
      onPress={() => {
        onOpen(index);
      }}
      style={line}
    >
      {columns}
    </TapArea>
  );
});
