import {
  PRODUCT_GLAZE_GROUPS,
  effectiveCatalogSort,
  type CatalogMenuSort,
  type CatalogSort,
  type CatalogSortVisibility,
} from '@persianpart/contract'

/** The menu entry to mark as selected: hidden or unlisted sorts (newest/oldest) show as default. */
export function selectedCatalogSort(
  sort: CatalogSort,
  visibility: CatalogSortVisibility,
): CatalogMenuSort {
  const effective = effectiveCatalogSort(sort, visibility)
  return effective === 'newest' || effective === 'oldest' ? 'default' : effective
}

/** Glaze families limited to the glazes present in the current facets. */
export function catalogGlazeGroups(facetGlazes: readonly string[]) {
  return PRODUCT_GLAZE_GROUPS.map((group) => ({
    label: group.label,
    values: group.values.filter((value) => facetGlazes.includes(value)),
  })).filter((group) => group.values.length > 0)
}

/** URL value for a picked sort: omitted only when it equals the admin default, so «پیش‌فرض» stays selectable. */
export function catalogSortParam(value: CatalogSort, configSort: CatalogSort): string {
  return value === configSort ? '' : value
}
