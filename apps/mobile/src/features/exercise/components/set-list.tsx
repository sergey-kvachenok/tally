import { Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

import { PART_TEST_ID, UiText } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

import { useNameInUnit } from '../hooks/use-name-in-unit';
import type { ListedSet, SetFieldLook } from '../lib/set-fields';
import { SetColumns } from './set-columns';
import { SetRow } from './set-row';

type Props<S extends ListedSet> = {
  readonly sets: readonly S[];
  /** The numbers of each set, in the order of the columns. */
  readonly looks: readonly SetFieldLook[];
  /** The index of the open set; none has it when no set is open. */
  readonly open: number;
  readonly isDone?: (set: S) => boolean;
  readonly onOpen: (index: number) => void;
  /** The open set, in its place among the rows. */
  readonly children: ReactNode;
  readonly testID: string;
};

/** The sets of an exercise one under another: the names of the columns, and a row for each but the open one. */
export const SetList = <S extends ListedSet>({
  sets,
  looks,
  open,
  isDone = () => false,
  onOpen,
  children,
  testID,
}: Props<S>) => {
  const nameIn = useNameInUnit();
  const { setList } = useTheme().theme.layout;
  const columnName = (text: string) => (
    <UiText size="column" weight="bold" tone="textSecondary">
      {text}
    </UiText>
  );
  return (
    <View testID={testID}>
      <SetColumns
        minHeight={setList.headMinHeight}
        first={columnName('#')}
        cells={looks.map(({ column, unit }) => columnName(nameIn(column, unit)))}
      />
      {sets.map((set, index) =>
        index === open ? (
          // Another set is another gesture: nothing typed or held goes over to it.
          <Fragment key={set.id}>{children}</Fragment>
        ) : (
          <SetRow
            key={set.id}
            testID={PART_TEST_ID.row(testID, index)}
            set={set}
            index={index}
            looks={looks}
            isDone={isDone(set)}
            onOpen={onOpen}
          />
        ),
      )}
    </View>
  );
};
