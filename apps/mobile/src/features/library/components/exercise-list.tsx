import type { LibraryGroup } from '@tally/shared/model';
import { type ReactElement, useCallback } from 'react';
import { SectionList, View } from 'react-native';

import { SectionTitle } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { GROUP_LABEL } from '../constants';
import { useMarkedId } from '../hooks/library-ui-store';
import { useMarkedInSight } from '../hooks/use-marked-in-sight';
import type { FoundExercise } from '../lib/search';
import { ExerciseRow } from './exercise-row';

/** A part of the list; without a group it has no name over it. */
export type ExerciseSection = {
  readonly group: LibraryGroup | null;
  readonly data: readonly FoundExercise[];
};

const GroupTitle = ({ group }: { readonly group: LibraryGroup }) => {
  const t = useMessages();
  const { titleTop, titleBottom } = useTheme().theme.layout.listSection;
  return (
    <View style={{ marginTop: titleTop, marginBottom: titleBottom }}>
      <SectionTitle>{t(GROUP_LABEL[group])}</SectionTitle>
    </View>
  );
};

const SectionEnd = () => <View style={{ height: useTheme().theme.layout.listSection.bottom }} />;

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
const renderEnd = () => <SectionEnd />;

type Props = {
  readonly sections: readonly ExerciseSection[];
  /** Under the last row. */
  readonly footer?: ReactElement;
};

/** Exercises on the whole height that is left; only the rows near the screen are mounted. */
export const ExerciseList = ({ sections, footer }: Props) => {
  const { top, side, bottom } = useTheme().theme.layout.list;
  const markedId = useMarkedId();
  const isMarked = markedId !== null && sections.some(({ data }) => data.some(isOf(markedId)));
  const cells = sections.reduce((count, { data }) => count + data.length + SECTION_CELLS, 0);
  const { frame, list, onMarkShown, room, listProps } = useMarkedInSight<
    FoundExercise,
    ExerciseSection
  >(isMarked, cells);
  const renderRow = useCallback(
    ({ item, index, section }: RowInfo) => (
      <ExerciseRow
        id={item.id}
        synonym={item.synonym}
        isLast={index === section.data.length - 1}
        onMarkShown={onMarkShown}
      />
    ),
    [onMarkShown],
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
        ListFooterComponent={footer}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: side,
          paddingBottom: bottom + room,
        }}
      />
    </View>
  );
};
