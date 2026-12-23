import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type ExerciseType, LIBRARY_TEST_ID } from '@tally/shared/model';

import { ICON, type Segment, Segments } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

import { TYPE_ICON, TYPE_LABEL } from '../constants';
import { chooseType } from '../hooks/library-ui-store';
import type { TypeFilter } from '../lib/filter';

const ALL = 'all';
type Value = ExerciseType | typeof ALL;

const typeOf = (value: Value): TypeFilter => (value === ALL ? null : value);
const choose = (value: Value): void => {
  chooseType(typeOf(value));
};
const testIdOf = (value: Value): string => LIBRARY_TEST_ID.type(typeOf(value));

type Props = { readonly types: readonly ExerciseType[]; readonly filter: TypeFilter };

/** «Все» and the types; the chosen one is filled. */
export const TypeRow = ({ types, filter }: Props) => {
  const t = useMessages();
  const all: Segment<Value> = {
    value: ALL,
    label: t(MESSAGE_KEY.LibraryAllTypes),
    icon: ICON.Squares,
  };
  const segments = types.map((type): Segment<Value> => ({
    value: type,
    label: t(TYPE_LABEL[type]),
    icon: TYPE_ICON[type],
  }));
  return (
    <Segments
      segments={[all, ...segments]}
      selected={filter ?? ALL}
      onChoose={choose}
      testIdOf={testIdOf}
    />
  );
};
