import catalogSource from '../../../../../supabase/seed/catalog.json';
import type { ShippedCatalog } from './catalog-store';

/** The exercise catalog the app ships with: the source file itself (decisions/offline.md). */
export const SHIPPED_CATALOG: ShippedCatalog = catalogSource;
