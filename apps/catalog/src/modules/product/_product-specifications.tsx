import { toPersianDigits } from '@/lib/format'
import {
  RulerIcon as SolarRulerIcon,
  RulerAngularIcon as SolarRulerAngularIcon,
  BoxIcon as SolarBoxIcon,
  LayersIcon as SolarLayersIcon,
  TagIcon as SolarTagIcon,
  ShopIcon as SolarShopIcon,
  ShieldCheckIcon as SolarShieldCheckIcon,
  StarsIcon as SolarStarsIcon,
  PaletteIcon as SolarPaletteIcon,
} from '@solar-icons/react/linear'
import type { PublicCatalogProduct as Product } from '@persianpart/contract/public-catalog'
import { ProductSpecRow } from './_product-spec-row'
import { ProductValues } from '@/components/product-values'
import {
  buildProductSpecEntries,
  type ProductSpecKey,
} from './_product-spec-items'

interface ProductSpecGridProps {
  product: Product
}

function specIcon(key: ProductSpecKey) {
  switch (key) {
    case 'unit':
    case 'sqmPerCarton':
      return <SolarBoxIcon size={14} />
    case 'weight':
    case 'secondaryUnit':
    case 'itemsPerPack':
    case 'piecesPerCarton':
      return <SolarLayersIcon size={14} />
    case 'approxCoverage':
    case 'dimensions':
      return <SolarRulerIcon size={14} />
    case 'thicknessMm':
      return <SolarRulerAngularIcon size={14} />
    case 'glaze':
      return <SolarStarsIcon size={14} />
    case 'color':
      return <SolarPaletteIcon size={14} />
    case 'stock':
      return <SolarTagIcon size={14} />
    case 'brand':
      return <SolarShopIcon size={14} />
    case 'grade':
      return <SolarShieldCheckIcon size={14} />
  }
}

export function ProductSpecGrid({
  product: activeProduct,
}: ProductSpecGridProps) {
  const entries = buildProductSpecEntries(activeProduct)

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-2 text-xs">
        {entries.map((entry) => {
          if (entry.key === 'stock') {
            return (
              <ProductSpecRow
                key={entry.key}
                icon={specIcon(entry.key)}
                label={entry.label}
              >
                <ProductValues product={activeProduct} />
              </ProductSpecRow>
            )
          }

          if (
            entry.key === 'dimensions' &&
            activeProduct.width &&
            activeProduct.height
          ) {
            return (
              <ProductSpecRow
                key={entry.key}
                icon={specIcon(entry.key)}
                label={entry.label}
                value={
                  <div className="flex gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity duration-200">
                    <span>{toPersianDigits(activeProduct.height)}</span>
                    <span className="opacity-70">&times;</span>
                    <span>{toPersianDigits(activeProduct.width)}</span>
                  </div>
                }
              />
            )
          }

          if (entry.key === 'thicknessMm') {
            return (
              <ProductSpecRow
                key={entry.key}
                icon={specIcon(entry.key)}
                label={entry.label}
                value={<bdi>{entry.textValue}</bdi>}
              />
            )
          }

          return (
            <ProductSpecRow
              key={entry.key}
              icon={specIcon(entry.key)}
              label={entry.label}
              value={entry.textValue}
              valueTone={
                entry.key === 'sqmPerCarton' ? 'text-primary' : undefined
              }
            />
          )
        })}
      </div>
    </div>
  )
}
