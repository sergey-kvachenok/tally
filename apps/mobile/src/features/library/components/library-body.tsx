import { hasMuscleGroup } from '@tally/shared/exercise';

import { useLibrary } from '../hooks/use-library';
import type { TypeFilter } from '../lib/filter';
import { isSearch } from '../lib/search';
import { ExercisesOfType } from './exercises-of-type';
import { GroupTiles } from './group-tiles';
import { SearchResults } from './search-results';

type Props = { readonly query: string; readonly filter: TypeFilter };

/** Under the search field: what it finds, or the tiles, or for «Кардио», which has none, its list. */
export const LibraryBody = ({ query, filter }: Props) => {
  const library = useLibrary();
  if (library === null) return null;
  const { exercises } = library;
  if (isSearch(query)) return <SearchResults exercises={exercises} query={query} />;
  if (filter !== null && !hasMuscleGroup({ type: filter })) {
    return <ExercisesOfType exercises={exercises} filter={filter} />;
  }
  return <GroupTiles exercises={exercises} filter={filter} />;
};
