import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_SETS_MAX, type PlannedSet, type SetValues } from '@tally/shared/model';
import { useCallback } from 'react';
import { View } from 'react-native';

import { AddButton, PART_TEST_ID, takeFocusedField, useIsReadOnly } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { SetFieldLook } from '../lib/set-fields';
import { OpenSet } from './open-set';
import { SetList } from './set-list';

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
 * The list of planned sets (requirements 4.6 «Подходы»), one of them open, and «+ Подход». What a change
 * does to the other sets is the caller's.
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
  const isReadOnly = useIsReadOnly();
  const { setList } = useTheme().theme.layout;
  const openRow = useCallback(
    (index: number) => {
      if (takeFocusedField()) onOpen(index);
    },
    [onOpen],
  );
  const openSet = sets[open];
  // The margin under the open set is part of the space over the button.
  const isLastOpen = open === sets.length - 1;
  const addTop = setList.add.top - (isLastOpen ? setList.open.vertical : 0);
  const isFull = sets.length >= EXERCISE_SETS_MAX;
  return (
    <View>
      <SetList testID={testID} sets={sets} looks={looks} open={open} onOpen={openRow}>
        {openSet === undefined ? null : (
          <OpenSet
            testID={PART_TEST_ID.open(testID)}
            set={openSet}
            index={open}
            looks={looks}
            onChange={(look, value) => {
              onChange(open, look.valuesOf(value));
              return true;
            }}
            onRemove={
              sets.length === 1 || isReadOnly
                ? undefined
                : () => {
                    if (takeFocusedField()) onRemove(open);
                  }
            }
          />
        )}
      </SetList>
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
