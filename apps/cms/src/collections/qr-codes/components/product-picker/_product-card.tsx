import type { ProductSummary } from './_product-summary'
import styles from './product-picker.module.css'

/** One product: thumbnail, base name, computed-name parts as chips, meta row. */
export function ProductCard({ product, compact = false }: { product: ProductSummary; compact?: boolean }) {
  return (
    <span className={styles.card} data-compact={compact || undefined}>
      <span className={styles.thumb} aria-hidden="true">
        {product.thumbUrl ? <img src={product.thumbUrl} alt="" loading="lazy" decoding="async" /> : <span>{product.title.slice(0, 1)}</span>}
      </span>
      <span className={styles.body}>
        <span className={styles.titleRow}>
          <span className={styles.title}>{product.title}</span>
          {!product.isActive && <span className={styles.badge}>غیرفعال</span>}
        </span>
        {product.chips.length > 0 && (
          <span className={styles.chips}>
            {product.chips.map((chip) => (
              <span key={chip} className={styles.chip}>{chip}</span>
            ))}
          </span>
        )}
        <span className={styles.meta}>
          {product.brand && <span>{product.brand}</span>}
          {product.sku && <span className={styles.sku}><bdi dir="ltr">{product.sku}</bdi></span>}
          {product.stock && <span className={styles.stock}>{product.stock}</span>}
        </span>
      </span>
    </span>
  )
}
