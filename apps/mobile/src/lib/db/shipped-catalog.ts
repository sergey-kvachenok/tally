import { catalogRowsOf, catalogSeedSchema } from '@tally/shared/model';

import catalogSource from '../../../../../supabase/seed/catalog.json';
import type { ShippedCatalog } from './catalog-store';
import { type Catalog, shownCatalogOf } from './catalog-view';

/** The exercise catalog the app ships with: the source file itself (decisions/offline.md). */
export const SHIPPED_CATALOG: ShippedCatalog = catalogSource;

/** It as the screens use it, for what has no SQLite: the web preview and the tests of pure functions. */
export const shippedCatalogView = (): Catalog =>
  shownCatalogOf(catalogRowsOf(catalogSeedSchema.parse(SHIPPED_CATALOG)));
