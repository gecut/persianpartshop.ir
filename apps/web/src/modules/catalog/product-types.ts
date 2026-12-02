import type { BlurCss } from "@persianpart/contract"
import type { GalleryMediaDetails } from "@/lib/media-url"
import type {
  Product as ContractProduct,
  CatalogProduct,
  CatalogProductDetail,
  ProductGlaze,
  Category,
  Brand,
  AvailabilityBadge,
} from '@persianpart/contract'

export type SupplyWarehouse = NonNullable<CatalogProductDetail['supplyWarehouses']>[number]

export interface ProductDimensions {
  width: number
  height: number
}

export type ProductType = 'tile' | 'other'

export interface Product {
  id: string
  slug: string
  name: string
  baseName?: string | null
  fullName?: string | null
  sku: string
  productType?: ProductType
  dimensions: ProductDimensions
  dimension: string
  brand: string
  color: string
  glaze?: ProductGlaze | null
  grade?: string
  category: string
  categoryId?: string | number | null
  unit?: 'bag' | 'bucket' | 'pack' | 'piece' | 'kg' | 'liter' | 'can' | 'branch' | 'box' | 'roll' | 'm2' | string
  secondary_unit?: 'meter' | 'kg' | 'cm' | 'g' | 'm' | string
  secondaryUnit?: 'meter' | 'kg' | 'cm' | 'g' | 'm' | string
  weight?: number
  itemsPerPack?: number
  approxCoverage?: string
  finalCustomerPricePerSqm: number
  pricePerM2: number
  previousPricePerM2?: number
  discountPercent?: number
  originalPricePerSqm?: number
  basePricePerSqm?: number
  discountPlanTitle?: string
  sqmPerCarton: number
  cartonsPerPallet?: number | null
  hasSupplySource?: boolean
  supplyWarehouses: SupplyWarehouse[]
  areaPerCarton: number
  piecesPerCarton: number
  tilesPerCarton: number
  cartonWeightKg: number
  thicknessMm?: number | null
  inventorySqm: number
  stockCartons: number
  inStock: boolean
  hideExactStock?: boolean
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock'
  description?: string
  richDescription?: string
  applications: string[]
  tags: string[]
  thumbnailUrl?: string
  blurCSS?: BlurCss
  images: string[]
  gallery: string[]
  galleryMediaIds?: Readonly<Record<string, string>>
  galleryMediaDetails?: Readonly<Record<string, GalleryMediaDetails>>
  createdAt?: string
}

export type {
  ContractProduct,
  CatalogProduct,
  ProductGlaze,
  Category,
  Brand,
  AvailabilityBadge,
}
