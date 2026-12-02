import type { PublicCatalogProduct } from '@persianpart/contract/public-catalog'
import {
  formatColor,
  formatGlaze,
  formatGrade,
  formatThicknessMm,
  formatUnit,
  toPersianDigits,
} from '@/lib/format'

export type ProductSpecKey =
  | 'unit'
  | 'weight'
  | 'secondaryUnit'
  | 'itemsPerPack'
  | 'approxCoverage'
  | 'dimensions'
  | 'thicknessMm'
  | 'glaze'
  | 'color'
  | 'sqmPerCarton'
  | 'stock'
  | 'piecesPerCarton'
  | 'brand'
  | 'grade'

export interface ProductSpecEntry {
  key: ProductSpecKey
  label: string
  textValue?: string
}

export function buildProductSpecEntries(
  product: PublicCatalogProduct,
): ProductSpecEntry[] {
  const entries: ProductSpecEntry[] = []

  if (product.productType === 'other') {
    entries.push({
      key: 'unit',
      label: 'واحد فروش',
      textValue: formatUnit(product.unit),
    })

    if (product.weight != null && product.weight > 0) {
      const unitText = product.secondaryUnit
        ? formatUnit(product.secondaryUnit)
        : formatUnit(product.unit)
      entries.push({
        key: 'weight',
        label: 'وزن / مقدار',
        textValue: `${toPersianDigits(product.weight)} ${unitText}`,
      })
    }

    if (product.secondaryUnit) {
      entries.push({
        key: 'secondaryUnit',
        label: 'واحد فرعی',
        textValue: formatUnit(product.secondaryUnit),
      })
    }

    if (product.itemsPerPack != null && product.itemsPerPack > 0) {
      entries.push({
        key: 'itemsPerPack',
        label: 'تعداد در بسته',
        textValue: toPersianDigits(product.itemsPerPack),
      })
    }

    if (product.approxCoverage) {
      entries.push({
        key: 'approxCoverage',
        label: 'پوشش تقریبی',
        textValue: product.approxCoverage,
      })
    }

    if (product.stock.mode !== 'hidden') {
      entries.push({ key: 'stock', label: 'موجودی انبار' })
    }

    entries.push({
      key: 'brand',
      label: 'برند',
      textValue: product.brand?.name ?? '',
    })

    if (product.grade) {
      entries.push({
        key: 'grade',
        label: 'درجه کیفی',
        textValue: formatGrade(product.grade),
      })
    }

    return entries
  }

  if (product.width && product.height) {
    entries.push({
      key: 'dimensions',
      label: 'ابعاد',
      textValue: `${toPersianDigits(product.height)} × ${toPersianDigits(product.width)}`,
    })
  }

  const thicknessText = formatThicknessMm(product.thicknessMm)
  if (thicknessText) {
    entries.push({
      key: 'thicknessMm',
      label: 'ضخامت',
      textValue: thicknessText,
    })
  }

  const glazeText = formatGlaze(product.glaze)
  if (glazeText) {
    entries.push({
      key: 'glaze',
      label: 'نوع لعاب',
      textValue: glazeText,
    })
  }

  const colorText = formatColor(product.color)
  if (colorText) {
    entries.push({
      key: 'color',
      label: 'رنگ',
      textValue: colorText,
    })
  }

  if (product.sqmPerCarton != null && product.sqmPerCarton > 0) {
    entries.push({
      key: 'sqmPerCarton',
      label: 'متراژ در هر کارتن',
      textValue: toPersianDigits(product.sqmPerCarton),
    })
  }

  if (product.stock.mode !== 'hidden') {
    entries.push({ key: 'stock', label: 'موجودی انبار' })
  }

  if (product.piecesPerCarton != null && product.piecesPerCarton > 0) {
    entries.push({
      key: 'piecesPerCarton',
      label: 'تعداد در هر کارتن',
      textValue: `${toPersianDigits(product.piecesPerCarton)} قالب`,
    })
  }

  entries.push({
    key: 'brand',
    label: 'برند',
    textValue: product.brand?.name ?? '',
  })

  if (product.grade) {
    entries.push({
      key: 'grade',
      label: 'درجه کیفی',
      textValue: formatGrade(product.grade),
    })
  }

  return entries
}
