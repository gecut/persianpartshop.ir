import {
  PRODUCT_GLAZE_OPTIONS,
  PRODUCT_GRADE_OPTIONS,
  compareCatalogDefault,
  isSellableStock,
  normalizeDimensionName,
  type CatalogBrowseInput,
  type CatalogRecord,
} from '@persianpart/contract'

const orderKey = (record: CatalogRecord) => ({
  id: record.id,
  baseName: record.baseName?.trim() || record.name,
  grade: record.grade,
  fullName: record.fullName?.trim() || record.name,
})

export function browseOffline(records: CatalogRecord[], filters: Omit<CatalogBrowseInput, 'page'>) {
  const search = filters.search.trim().toLowerCase()
  const dimension = filters.dimension ? normalizeDimensionName(filters.dimension) : null
  const gradeValues = new Set(PRODUCT_GRADE_OPTIONS.filter(grade => filters.grades.includes(grade.label)).map(grade => String(grade.value)))
  const glazeValues = new Set(
    PRODUCT_GLAZE_OPTIONS
      .filter(glaze => filters.glazes.includes(glaze.value) || filters.glazes.includes(glaze.label))
      .map(glaze => String(glaze.value))
  )
  const matches = records.filter(record => {
    const brand = typeof record.brand === 'object' ? record.brand?.name ?? 'پرشین پارت' : 'پرشین پارت'
    const category = typeof record.category === 'object' ? record.category?.name ?? 'عمومی' : 'عمومی'
    const color = record.color || 'استاندارد'
    const tags = record.tags?.flatMap(tag => typeof tag === 'object' && tag.name ? [tag.name] : []) ?? []
    const size = record.productType === 'other'
      ? record.weight && record.weight > 0 ? `${record.weight} کیلوگرم` : ''
      : (typeof record.dimension === 'object' ? record.dimension?.name : undefined) ?? `${record.width ?? 60}×${record.height ?? 120}`
    if (dimension && normalizeDimensionName(size) !== dimension || filters.category && category !== filters.category) return false
    if (filters.brands.length && !filters.brands.includes(brand) || filters.colors.length && !filters.colors.includes(color)) return false
    if (filters.glazes.length && !glazeValues.has(record.glaze ?? '')) return false
    if (filters.grades.length && !gradeValues.has(record.grade ?? '') || filters.tags.length && !tags.some(tag => filters.tags.includes(tag))) return false
    if (filters.supplyMode ? !record.hasSupplySource : filters.inStock && !record.matchesInStockFilter) return false
    return !search || [record.fullName, record.baseName, record.name, record.sku, brand, record.color ?? 'استاندارد', size, ...tags]
      .some(value => value?.toLowerCase().includes(search))
  })
  return matches.sort((a, b) => {
    const byDefault = () => compareCatalogDefault(orderKey(a), orderKey(b))
    const newest = () => Date.parse(b.createdAt) - Date.parse(a.createdAt) || Number(b.id) - Number(a.id)
    const bySellable = () => Number(isSellableStock(b)) - Number(isSellableStock(a))
    switch (filters.sort) {
      case 'default': return byDefault()
      case 'newest': return newest()
      case 'oldest': return -newest()
      case 'cheapest': return a.finalCustomerPricePerSqm - b.finalCustomerPricePerSqm || byDefault()
      case 'expensive': return b.finalCustomerPricePerSqm - a.finalCustomerPricePerSqm || byDefault()
      case 'most_stock': return bySellable() || (isSellableStock(a) ? b.inventorySqm - a.inventorySqm : 0) || byDefault()
      case 'least_stock': return bySellable() || (isSellableStock(a) ? a.inventorySqm - b.inventorySqm : 0) || byDefault()
    }
  })
}
