import type { Group } from '@tally/shared/exercise';
import { type ReactElement, useCallback } from 'react';
import { SectionList, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { useMarkedId } from '../hooks/library-ui-store';
import { useGroupName } from '../hooks/use-group-name';
import { useMarkedInSight } from '../hooks/use-marked-in-sight';
import { useSteadyEnd } from '../hooks/use-steady-end';
import type { FoundExercise } from '../lib/search';
import { ExerciseRow, type RowKind } from './exercise-row';
import { ListSectionEnd, ListSectionTitle } from './list-section';

/** A part of the list; without a group it has no name over it. */
export type ExerciseSection = {
  readonly group: Group | null;
  readonly data: readonly FoundExercise[];
};

const GroupTitle = ({ group }: { readonly group: Group }) => {
  const nameOf = useGroupName();
  return <ListSectionTitle>{nameOf(group)}</ListSectionTitle>;
};

type ListInfo = { readonly section: ExerciseSection };

const FRAME = { flex: 1 } as const;

const isOf =
  (id: string) =>
  (exercise: FoundExercise): boolean =>
    exercise.id === id;
const idOf = ({ id }: FoundExercise): string => id;
type RowInfo = ListInfo & { readonly item: FoundExercise; readonly index: number };

/** What the list makes of a section besides its rows: its title and its end. */
const SECTION_CELLS = 2;
const renderTitle = ({ section }: ListInfo) =>
  section.group === null ? null : <GroupTitle group={section.group} />;
const renderEnd = () => <ListSectionEnd />;

type Props = {
  readonly sections: readonly ExerciseSection[];
  /** What the rows are for; an exercise outside the archive opens to be changed. */
  readonly rows?: RowKind;
  /** Over the first section. */
  readonly header?: ReactElement | undefined;
  /** The header is the head of the screen: it has its own room at the sides, and the list begins under it. */
  readonly isHeaderOfScreen?: boolean;
  /** Under the last row. */
  readonly footer?: ReactElement;
};

/** Exercises on the whole height that is left; only the rows near the screen are mounted. */
export const ExerciseList = ({
  sections,
  rows = 'live',
  header,
  isHeaderOfScreen = false,
  footer,
}: Props) => {
  const { top, side, bottom } = useTheme().theme.layout.list;
  const markedId = useMarkedId();
  const isMarked = markedId !== null && sections.some(({ data }) => data.some(isOf(markedId)));
  const cells = sections.reduce((count, { data }) => count + data.length + SECTION_CELLS, 0);
  const { frame, list, onMarkShown, room, listProps } = useMarkedInSight<
    FoundExercise,
    ExerciseSection
  >(isMarked, cells);
  const { minHeight, onEnd } = useSteadyEnd();
  const renderRow = useCallback(
    ({ item, index, section }: RowInfo) => (
      <ExerciseRow
        id={item.id}
        synonym={item.synonym}
        kind={rows}
        isLast={index === section.data.length - 1}
        onMarkShown={onMarkShown}
      />
    ),
    [onMarkShown, rows],
  );
  return (
    <View ref={frame} style={FRAME}>
      <SectionList
        ref={list}
        {...listProps}
        sections={sections}
        keyExtractor={idOf}
        renderItem={renderRow}
        renderSectionHeader={renderTitle}
        renderSectionFooter={renderEnd}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={
          isHeaderOfScreen
            ? { marginTop: -top, marginHorizontal: -side, marginBottom: top }
            : undefined
        }
        onScrollEndDrag={onEnd}
        onMomentumScrollEnd={onEnd}
        ListFooterComponent={footer}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          minHeight,
          paddingTop: top,
          paddingHorizontal: side,
          paddingBottom: bottom + room,
        }}
      />
    </View>
  );
};
