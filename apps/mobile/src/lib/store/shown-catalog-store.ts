import { createStore, type StoreApi } from 'zustand/vanilla';

import type { Catalog } from '../db/catalog-view';

// The exercise catalog the screens read, in a store of its own: it is not the user's, no command
// writes it and no projection touches it. The runtime fills it from SQLite at a start and after a
// fetch that changed the stored catalog (decisions/offline.md, "The catalog on the phone").

/** Null until the runtime has read the catalog. */
type ShownCatalog = { readonly catalog: Catalog | null };
export type ShownCatalogStore = StoreApi<ShownCatalog>;

export const createShownCatalogStore = (): ShownCatalogStore =>
  createStore<ShownCatalog>()(() => ({ catalog: null }));

/** The app's one. */
export const shownCatalogStore: ShownCatalogStore = createShownCatalogStore();

export const showCatalog = (store: ShownCatalogStore, catalog: Catalog): void => {
  store.setState({ catalog });
};
