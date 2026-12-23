import { MESSAGE_KEY } from '@tally/shared/i18n';
import {
  EXERCISE_SETS_MAX,
  type OwnExerciseType,
  type PlannedSet,
  type SetValues,
  type WeightUnit,
} from '@tally/shared/model';
import { useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { AddButton, takeFocusedField, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { WEIGHT_UNIT_LABEL } from '@/lib/i18n/unit-labels';
import { useTheme } from '@/lib/theme/use-theme';

import { setFieldLooks } from '../lib/set-fields';
import { OpenSet } from './open-set';
import { SetColumns } from './set-columns';
import { SetRow } from './set-row';

type Props = {
  readonly sets: readonly PlannedSet[];
  readonly type: OwnExerciseType;
  /** Of the weights, and of their step. */
  readonly weightUnit: WeightUnit;
  readonly weightStep: number;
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
  type,
  weightUnit,
  weightStep,
  open,
  onOpen,
  onChange,
  onAdd,
  onRemove,
  testID,
}: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const { setList } = useTheme().theme.layout;
  const looks = useMemo(
    () => setFieldLooks(type, { unit: weightUnit, step: weightStep }),
    [type, weightUnit, weightStep],
  );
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
        cells={looks.map(({ column }) =>
          columnName(format({ key: column, params: { unit: t(WEIGHT_UNIT_LABEL[weightUnit]) } })),
        )}
      />
      {sets.map((set, index) =>
        index === open ? (
          <OpenSet
            key={set.id}
            testID={`${testID}-open`}
            set={set}
            index={index}
            looks={looks}
            weightUnit={weightUnit}
            onChange={onChange}
            onRemove={
              sets.length === 1
                ? undefined
                : () => {
                    if (takeFocusedField()) onRemove(index);
                  }
            }
          />
        ) : (
          <SetRow
            key={set.id}
            testID={`${testID}-${index}`}
            set={set}
            index={index}
            looks={looks}
            weightUnit={weightUnit}
            onOpen={openRow}
          />
        ),
      )}
      <View
        style={{
          paddingTop: addTop,
          paddingBottom: isFull ? setList.add.hintBottom : setList.add.bottom,
        }}
      >
        <AddButton
          testID={`${testID}-add`}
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
    </View>
  );
};
