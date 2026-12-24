import { hasGroup } from '@tally/shared/exercise';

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
  if (isSearch(query)) return <SearchResults library={library} query={query} />;
  if (filter !== null && !hasGroup({ type: filter })) {
    return <ExercisesOfType exercises={library.exercises} filter={filter} />;
  }
  return <GroupTiles library={library} filter={filter} />;
};
