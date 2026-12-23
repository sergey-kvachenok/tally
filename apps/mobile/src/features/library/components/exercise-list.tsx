import type { ReactElement } from 'react';
import { SectionList, View } from 'react-native';

import { SectionTitle } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { GROUP_LABEL } from '../constants';
import type { ListGroup } from '../lib/groups';
import type { FoundExercise } from '../lib/search';
import { ExerciseRow } from './exercise-row';

/** A part of the list; without a group it has no name over it. */
export type ExerciseSection = {
  readonly group: ListGroup | null;
  readonly data: readonly FoundExercise[];
};

const GroupTitle = ({ group }: { readonly group: ListGroup }) => {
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

const idOf = ({ id }: FoundExercise): string => id;
const renderRow = ({ item, index, section }: ListInfo & { item: FoundExercise; index: number }) => (
  <ExerciseRow id={item.id} synonym={item.synonym} isLast={index === section.data.length - 1} />
);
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
  return (
    <SectionList
      sections={sections}
      keyExtractor={idOf}
      renderItem={renderRow}
      renderSectionHeader={renderTitle}
      renderSectionFooter={renderEnd}
      stickySectionHeadersEnabled={false}
      ListFooterComponent={footer}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: top, paddingHorizontal: side, paddingBottom: bottom }}
    />
  );
};
