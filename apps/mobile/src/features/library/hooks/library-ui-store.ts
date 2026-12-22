import { create } from 'zustand';

import type { TypeFilter } from '../lib/filter';

// The chosen type of the library: one for the main screen and the group screens, as in the prototype,
// so that it is kept when a tile is opened (requirements 4.2). Not stored: a start shows «Все».

type LibraryUi = { readonly filter: TypeFilter };

const useLibraryUi = create<LibraryUi>()(() => ({ filter: null }));

export const useTypeFilter = (): TypeFilter => useLibraryUi(({ filter }) => filter);

/** A tap on a type; on the chosen one, it is chosen no more. */
export const chooseType = (tapped: TypeFilter): void => {
  useLibraryUi.setState(({ filter }) => ({ filter: tapped === filter ? null : tapped }));
};
