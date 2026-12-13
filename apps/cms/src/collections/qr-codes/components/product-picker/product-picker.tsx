'use client'

import { useId, useRef, useState } from 'react'
import type { RelationshipFieldClientComponent } from 'payload'
import { FieldDescription, FieldError, FieldLabel, useConfig, useField } from '@payloadcms/ui'
import { ProductCard } from './_product-card'
import type { ProductSummary } from './_product-summary'
import { useProductSearch, useSelectedProduct } from './_use-product-search'
import styles from './product-picker.module.css'

type RelationValue = number | string | { id?: number | string; value?: number | string } | null | undefined

function toId(value: RelationValue): number | null {
  const raw = value && typeof value === 'object' ? (value.value ?? value.id) : value
  const id = typeof raw === 'string' ? Number(raw) : raw
  return typeof id === 'number' && Number.isInteger(id) ? id : null
}

/**
 * Replaces the default product relationship select on QR codes with a
 * searchable list that renders each product's computed name as a card.
 * The stored value stays a plain product id.
 */
export const ProductPicker: RelationshipFieldClientComponent = ({ field, path, readOnly }) => {
  const { config } = useConfig()
  const apiBase = `${config.serverURL ?? ''}${config.routes.api}`
  const adminBase = `${config.serverURL ?? ''}${config.routes.admin}`
  const { value, setValue, showError, errorMessage, disabled } = useField<RelationValue>({ path })
  const isReadOnly = Boolean(readOnly || field.admin?.readOnly || disabled)

  const selectedId = toId(value)
  const [lastPicked, setLastPicked] = useState<ProductSummary | null>(null)
  const { summary: selected, failed } = useSelectedProduct(apiBase, selectedId, lastPicked)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const search = useProductSearch(apiBase, query, open)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listId = useId()
  const inputId = `field-${path.replace(/\./g, '__')}`

  function openList() {
    if (isReadOnly) return
    setOpen(true)
    setActiveIndex(0)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  function closeList() {
    setOpen(false)
    setQuery('')
  }

  function pick(product: ProductSummary) {
    setLastPicked(product)
    setValue(product.id)
    closeList()
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    const count = search.results.length
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (count ? (index + 1) % count : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (count ? (index - 1 + count) % count : 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const product = search.results[activeIndex]
      if (product) pick(product)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeList()
    }
  }

  const activeOption = open ? search.results[activeIndex] : undefined

  return (
    <div className={`field-type ${styles.root}`} dir="rtl">
      <FieldLabel label={field.label} path={path} required={field.required} htmlFor={inputId} />
      <FieldError path={path} showError={showError} message={errorMessage} />

      {selectedId != null && !open && (
        <div className={styles.selected} data-error={showError || undefined}>
          {selected ? (
            <ProductCard product={selected} />
          ) : (
            <span className={styles.placeholder}>{failed ? `محصول ${selectedId} پیدا نشد یا دسترسی ندارید.` : 'در حال بارگذاری محصول…'}</span>
          )}
          <span className={styles.selectedActions}>
            <a className={styles.linkButton} href={`${adminBase}/collections/products/${selectedId}`} target="_blank" rel="noreferrer">
              صفحهٔ محصول
            </a>
            {!isReadOnly && (
              <>
                <button type="button" className={styles.linkButton} onClick={openList}>تغییر</button>
                <button type="button" className={`${styles.linkButton} ${styles.danger}`} onClick={() => setValue(null)}>حذف اتصال</button>
              </>
            )}
          </span>
        </div>
      )}

      {selectedId == null && !open && (
        <button type="button" id={inputId} className={styles.empty} onClick={openList} disabled={isReadOnly}>
          <span className={styles.emptyIcon} aria-hidden="true">+</span>
          <span>{isReadOnly ? 'محصولی متصل نیست' : 'انتخاب محصول'}</span>
        </button>
      )}

      {open && (
        <div className={styles.panel}>
          <div className={styles.searchRow}>
            <input
              ref={inputRef}
              id={inputId}
              className={styles.search}
              type="search"
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeOption ? `${listId}-${activeOption.id}` : undefined}
              placeholder="جست‌وجو با نام، سایز، رنگ یا کد کالا…"
              autoComplete="off"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={onKeyDown}
            />
            <button type="button" className={styles.linkButton} onClick={closeList}>انصراف</button>
          </div>

          <div className={styles.status} aria-live="polite">
            {search.status === 'loading' && 'در حال جست‌وجو…'}
            {search.status === 'error' && 'جست‌وجو ممکن نشد؛ دوباره تلاش کنید.'}
            {search.status === 'ready' &&
              (search.results.length === 0
                ? 'محصولی پیدا نشد.'
                : query.trim()
                  ? `${search.total.toLocaleString('fa-IR')} نتیجه${search.total > search.results.length ? ` — ${search.results.length.toLocaleString('fa-IR')} مورد اول` : ''}`
                  : 'آخرین محصولات ویرایش‌شده')}
          </div>

          <ul id={listId} role="listbox" aria-label={typeof field.label === 'string' ? field.label : 'محصولات'} className={styles.list}>
            {search.results.map((product, index) => (
              <li
                key={product.id}
                id={`${listId}-${product.id}`}
                role="option"
                aria-selected={product.id === selectedId}
                aria-label={product.fullName}
                data-active={index === activeIndex || undefined}
                className={styles.option}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(product)}
              >
                <ProductCard product={product} compact />
                {product.id === selectedId && <span className={styles.check} aria-hidden="true">✓</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <FieldDescription path={path} description={field.admin?.description} />
    </div>
  )
}
