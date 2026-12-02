import {
  PRODUCT_COLOR_OPTIONS,
  glazeLabel,
  normalizeProductColor,
} from '@persianpart/contract'
import { toPersianDigits } from '@/lib/utils/currency'
import { formatUnit } from '@/lib/utils/unit'
import { formatGrade } from '@/modules/catalog/catalog-mapper'
import type { Product } from '@/modules/catalog/product-types'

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

export function formatThicknessMm(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return ''
  const rounded = Math.round(value * 100) / 100
  return `${toPersianDigits(rounded)} میلی\u200Cمتر`
}

export function formatTileColor(value: string | null | undefined): string {
  const normalized = normalizeProductColor(value)
  if (!normalized || normalized === 'استاندارد') return ''
  return (
    PRODUCT_COLOR_OPTIONS.find((option) => option.value === normalized)?.label ??
    normalized
  )
}

export function buildProductSpecEntries(product: Product): ProductSpecEntry[] {
  const entries: ProductSpecEntry[] = []

  if (product.productType === 'other') {
    entries.push({
      key: 'unit',
      label: 'واحد فروش',
      textValue: formatUnit(product.unit),
    })

    if (product.weight != null && product.weight > 0) {
      const secUnit = product.secondary_unit || product.secondaryUnit
      const unitText = secUnit ? formatUnit(secUnit) : formatUnit(product.unit)
      entries.push({
        key: 'weight',
        label: 'وزن / مقدار',
        textValue: `${toPersianDigits(product.weight)} ${unitText}`,
      })
    }

    const secondaryUnit = product.secondary_unit || product.secondaryUnit
    if (secondaryUnit) {
      entries.push({
        key: 'secondaryUnit',
        label: 'واحد فرعی',
        textValue: formatUnit(secondaryUnit),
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

    entries.push({
      key: 'stock',
      label: 'موجودی انبار',
    })

    entries.push({
      key: 'brand',
      label: 'برند',
      textValue: product.brand,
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

  if (product.dimensions?.width && product.dimensions?.height) {
    entries.push({
      key: 'dimensions',
      label: 'ابعاد',
      textValue: `${toPersianDigits(product.dimensions.height)} × ${toPersianDigits(product.dimensions.width)}`,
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

  const glazeText = glazeLabel(product.glaze)
  if (glazeText) {
    entries.push({
      key: 'glaze',
      label: 'نوع لعاب',
      textValue: glazeText,
    })
  }

  const colorText = formatTileColor(product.color)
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

  entries.push({
    key: 'stock',
    label: 'موجودی انبار',
  })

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
    textValue: product.brand,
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
