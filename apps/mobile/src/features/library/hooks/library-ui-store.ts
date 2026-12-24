import { create } from 'zustand';

import type { TypeFilter } from '../lib/filter';

// What the user looks at in the library, for all its screens. Not stored: a start shows «Все» and no
// search.

type LibraryUi = {
  /** One for the main screen and the group screens, so it is kept when a tile is opened (requirements 4.2). */
  readonly filter: TypeFilter;
  /** The text of the search on the main screen. */
  readonly query: string;
  /** The exercise created or saved just now: its row is marked once. */
  readonly markedId: string | null;
};

/** Every type and no search. */
const EVERYTHING = { filter: null, query: '' } as const;

const useLibraryUi = create<LibraryUi>()(() => ({ ...EVERYTHING, markedId: null }));

export const useTypeFilter = (): TypeFilter => useLibraryUi(({ filter }) => filter);
export const useQuery = (): string => useLibraryUi(({ query }) => query);
export const useMarkedId = (): string | null => useLibraryUi(({ markedId }) => markedId);
export const useIsMarked = (id: string): boolean => useLibraryUi(({ markedId }) => markedId === id);

/** A tap on a type; on the chosen one, it is chosen no more. */
export const chooseType = (tapped: TypeFilter): void => {
  useLibraryUi.setState(({ filter }) => ({ filter: tapped === filter ? null : tapped }));
};

export const setQuery = (query: string): void => {
  useLibraryUi.setState({ query });
};

export const showEverything = (): void => {
  useLibraryUi.setState(EVERYTHING);
};

/** The library as it is after an exercise was created or saved: no type, no search, its row marked. */
export const markExercise = (id: string): void => {
  useLibraryUi.setState({ ...EVERYTHING, markedId: id });
};

/** Marks its row in the list the user looks at: the type and the search stay. */
export const markAgain = (id: string): void => {
  useLibraryUi.setState({ markedId: id });
};

export const unmarkExercise = (): void => {
  useLibraryUi.setState({ markedId: null });
};
