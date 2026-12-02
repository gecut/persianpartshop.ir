import type { Metadata } from 'next'
import type { CatalogOutput } from '@persianpart/contract/public-catalog'
import type { PublicCatalogProduct } from '@persianpart/contract/public-catalog'
import {
  formatColor,
  formatProductName,
  hasColorInName,
  hasDimensionInName,
} from '@/lib/format'

type ProductShareInput = PublicCatalogProduct & { fullName?: string | null }

function productMetadataDescription(product: ProductShareInput): string {
  const displayName = formatProductName(product)
  const includeDimension =
    product.productType !== 'other' &&
    Boolean(product.dimension?.name) &&
    !hasDimensionInName(
      displayName,
      product.dimension?.name,
      product.width,
      product.height,
    )
  const formattedColor =
    product.productType !== 'other' ? formatColor(product.color) : ''
  const includeColor =
    Boolean(formattedColor) && !hasColorInName(displayName, product.color)

  return [
    displayName,
    product.brand?.name,
    product.category?.name,
    includeDimension ? product.dimension?.name : null,
    includeColor ? formattedColor : null,
  ]
    .filter(Boolean)
    .join('، ')
}

export function buildProductShareMetadata(
  {
    product,
    config,
  }: { product: ProductShareInput; config: CatalogOutput<'product'>['config'] },
  origin: string,
): Metadata {
  const displayName = formatProductName(product)
  const url = `${origin}/p/${product.id}`
  const description = productMetadataDescription(product)
  const image =
    product.cover ??
    product.photos[0] ??
    config.shareImage ??
    config.fallbackImage
  return {
    title: displayName,
    description,
    openGraph: {
      type: 'website',
      locale: 'fa_IR',
      title: displayName,
      description,
      url,
      ...(image ? { images: [image] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: displayName,
      description,
      ...(image ? { images: [image.url] } : {}),
    },
  }
}
