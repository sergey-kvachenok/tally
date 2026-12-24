import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_SETS_MAX, type PlannedSet, type SetValues } from '@tally/shared/model';
import { useCallback } from 'react';
import { View } from 'react-native';

import { AddButton, PART_TEST_ID, takeFocusedField, UiText, useIsReadOnly } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { SetFieldLook } from '../lib/set-fields';
import { useNameInUnit } from '../hooks/use-name-in-unit';
import { OpenSet } from './open-set';
import { SetColumns } from './set-columns';
import { SetRow } from './set-row';

type Props = {
  readonly sets: readonly PlannedSet[];
  /** The numbers of each set, in the order of the columns. */
  readonly looks: readonly SetFieldLook[];
  /** The index of the open set. */
  readonly open: number;
  readonly onOpen: (index: number) => void;
  readonly onChange: (index: number, values: Partial<SetValues>) => void;
  readonly onAdd: () => void;
  readonly onRemove: (index: number) => void;
  readonly testID: string;
};

/**
 * The list of planned sets (requirements 4.6 «Подходы»): the names of the columns, a row per set, one
 * of them open, and «+ Подход». What a change does to the other sets is the caller's.
 */
export const SetEditor = ({
  sets,
  looks,
  open,
  onOpen,
  onChange,
  onAdd,
  onRemove,
  testID,
}: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const nameIn = useNameInUnit();
  const isReadOnly = useIsReadOnly();
  const { setList } = useTheme().theme.layout;
  const openRow = useCallback(
    (index: number) => {
      if (takeFocusedField()) onOpen(index);
    },
    [onOpen],
  );
  const columnName = (text: string) => (
    <UiText size="column" weight="bold" tone="textSecondary">
      {text}
    </UiText>
  );
  // The margin under the open set is part of the space over the button.
  const isLastOpen = open === sets.length - 1;
  const addTop = setList.add.top - (isLastOpen ? setList.open.vertical : 0);
  const isFull = sets.length >= EXERCISE_SETS_MAX;
  return (
    <View>
      <SetColumns
        minHeight={setList.headMinHeight}
        first={columnName('#')}
        cells={looks.map(({ column, unit }) => columnName(nameIn(column, unit)))}
      />
      {sets.map((set, index) =>
        index === open ? (
          <OpenSet
            key={set.id}
            testID={PART_TEST_ID.open(testID)}
            set={set}
            index={index}
            looks={looks}
            onChange={(look, value) => {
              onChange(index, look.valuesOf(value));
              return true;
            }}
            onRemove={
              sets.length === 1 || isReadOnly
                ? undefined
                : () => {
                    if (takeFocusedField()) onRemove(index);
                  }
            }
          />
        ) : (
          <SetRow
            key={set.id}
            testID={PART_TEST_ID.row(testID, index)}
            set={set}
            index={index}
            looks={looks}
            onOpen={openRow}
          />
        ),
      )}
      {isReadOnly ? null : (
        <View
          style={{
            paddingTop: addTop,
            paddingBottom: isFull ? setList.add.hintBottom : setList.add.bottom,
          }}
        >
          <AddButton
            testID={PART_TEST_ID.add(testID)}
            place="card"
            label={t(MESSAGE_KEY.SetAdd)}
            accessibilityLabel={t(MESSAGE_KEY.SetAddLabel)}
            reason={
              isFull
                ? format({ key: MESSAGE_KEY.SetsLimit, params: { max: EXERCISE_SETS_MAX } })
                : null
            }
            onPress={() => {
              if (takeFocusedField()) onAdd();
            }}
          />
        </View>
      )}
    </View>
  );
};
