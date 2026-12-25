import catalogSource from '@tally/shared/catalog.json';
import { catalogRowsOf, catalogSeedSchema } from '@tally/shared/model';

import type { ShippedCatalog } from './catalog-store';
import { type Catalog, catalogOf } from './catalog-view';

/** The exercise catalog the app ships with: the source file itself (decisions/local-data.md, "The catalog"). */
export const SHIPPED_CATALOG: ShippedCatalog = catalogSource;

/** It as the screens use it, for what has no SQLite: the web preview and the tests of pure functions. */
export const shippedCatalogView = (): Catalog =>
  catalogOf(catalogRowsOf(catalogSeedSchema.parse(SHIPPED_CATALOG)));
