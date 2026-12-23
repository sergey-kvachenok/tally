import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly first: ReactNode;
  /** One per number of a set. */
  readonly cells: readonly ReactNode[];
  readonly minHeight: number;
};

/** A line of the list of sets: the set's number, its numbers in equal columns, and the room at the end. */
export const SetColumns = ({ first, cells, minHeight }: Props) => {
  const { setList } = useTheme().theme.layout;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight }}>
      <View style={{ width: setList.first }}>{first}</View>
      {cells.map((cell, index) => (
        <View key={index} style={{ flex: 1, alignItems: 'center' }}>
          {cell}
        </View>
      ))}
      <View style={{ width: setList.end }} />
    </View>
  );
};
