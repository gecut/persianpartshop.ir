import { effectiveCatalogSort, type CatalogMenuSort, type CatalogSort, type CatalogSortVisibility } from '@persianpart/contract'

/** The menu entry to mark as selected: hidden or unlisted sorts (newest/oldest) show as default. */
export function selectedSortFor(sort: CatalogSort, visibility: CatalogSortVisibility): CatalogMenuSort {
  const effective = effectiveCatalogSort(sort, visibility)
  return effective === 'newest' || effective === 'oldest' ? 'default' : effective
}
