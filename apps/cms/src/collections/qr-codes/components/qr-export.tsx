'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth, useSelection } from '@payloadcms/ui'
import { selectedIds } from './_selected-ids'
import styles from './qr-tools.module.css'

type LabelVariant = 'premium' | 'compact'

const VARIANTS: Array<{ id: LabelVariant; title: string; detail: string }> = [
  { id: 'premium', title: 'لوکس', detail: 'برچسب ۶×۸ سانتی‌متر، قاب قرمز، با متن «قیمت و ویژگی‌های کالا»' },
  { id: 'compact', title: 'فشرده', detail: 'برچسب ۴×۴ سانتی‌متر، فقط کد، بدون قاب و بدون متن (برای کالاهای غیرلوکس)' },
]

function canManageQrClient(user: unknown): boolean {
  if (!user || typeof user !== 'object') return false
  const u = user as Record<string, unknown>
  if (u.collection !== 'admins' || u.isActive === false) return false
  if (u.role === 'manager' || u.role === 'superadmin') return true
  if (Array.isArray(u.roles)) return u.roles.some((r) => r === 'manager' || r === 'superadmin')
  return false
}

function downloadFilename(disposition: string | null): string {
  if (!disposition) return 'qr-labels.zip'
  const match = /filename\*?=(?:UTF-8''|")?([^";\n]+)"?/i.exec(disposition)
  return match?.[1]?.trim() || 'qr-labels.zip'
}

export function QrExport() {
  const router = useRouter()
  const { user } = useAuth()
  const { selected, selectAll } = useSelection()
  const [countInput, setCountInput] = useState('10')
  const [store, setStore] = useState('')
  const [picking, setPicking] = useState(false)
  const [variant, setVariant] = useState<LabelVariant | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  if (!canManageQrClient(user)) return null

  const ids = selectedIds(selected)
  const trimmedCount = countInput.trim()
  const parsedCount = trimmedCount === '' ? Number.NaN : Number(trimmedCount)
  const isValidCount = Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 500
  const isAllAvailable = selectAll === 'allAvailable'
  const selectionInvalid = isAllAvailable || ids.length === 0 || ids.length > 500
  const exportDisabled = busy || selectionInvalid

  async function generate() {
    if (!isValidCount) return
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/qr-codes/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ count: parsedCount, store }),
      })
      const data = (await response.json().catch(() => ({}))) as { ids?: number[]; error?: string }
      if (!response.ok) throw new Error(data.error ?? 'ساخت کدها ممکن نشد.')
      setMessage(`${(data.ids?.length ?? 0).toLocaleString('fa-IR')} کد جدید ساخته شد.`)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ساخت کدها ممکن نشد.')
    } finally { setBusy(false) }
  }

  async function exportZip() {
    if (!variant) return
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/qr-codes/export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, variant }),
      })
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error ?? 'دریافت خروجی ممکن نشد.')
      }
      const blob = await response.blob().catch(() => {
        throw new Error('دریافت خروجی نیمه‌کاره ماند؛ دوباره تلاش کنید.')
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = downloadFilename(response.headers.get('Content-Disposition'))
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setPicking(false)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'دریافت خروجی ممکن نشد.')
    } finally { setBusy(false) }
  }

  return (
    <section dir="rtl" className={styles.panel} aria-label="ساخت و دریافت کدهای QR">
      <h3 className={styles.title}>ساخت و خروجی برچسب</h3>
      <div className={styles.row}>
        <label className={`${styles.field} ${styles.fieldNarrow}`}>
          تعداد
          <input type="number" inputMode="numeric" min={1} max={500} value={countInput} onChange={(e) => setCountInput(e.target.value)} />
        </label>
        <label className={styles.field}>
          فروشگاه / محل
          <input type="text" maxLength={120} value={store} onChange={(e) => setStore(e.target.value)} />
        </label>
        <button type="button" className="btn btn--style-primary btn--size-medium" disabled={busy || !isValidCount} onClick={() => void generate()}>ساخت کدهای جدید</button>
      </div>
      <div className={styles.divider} />
      <div className={styles.row}>
        <button type="button" className="btn btn--style-secondary btn--size-medium" disabled={exportDisabled} onClick={() => { setVariant(null); setPicking(true) }}>
          دریافت خروجی QR (ZIP) — {ids.length.toLocaleString('fa-IR')} کد انتخاب‌شده
        </button>
        {isAllAvailable && <span className={styles.hint}>برای خروجی، ردیف‌ها را در همین صفحه انتخاب کنید (حداکثر ۵۰۰).</span>}
      </div>
      {picking && !selectionInvalid && (
        <fieldset className={styles.variants}>
          <legend>{ids.length.toLocaleString('fa-IR')} برچسب با کدام طرح ساخته شود؟</legend>
          {VARIANTS.map((option) => (
            <label key={option.id} className={`${styles.variant} ${variant === option.id ? styles.variantActive : ''}`}>
              <input type="radio" name="qr-variant" checked={variant === option.id} onChange={() => setVariant(option.id)} />
              <span><strong>{option.title}</strong><small>{option.detail}</small></span>
            </label>
          ))}
          <div className={styles.row}>
            <button type="button" className="btn btn--style-primary btn--size-medium" disabled={busy || !variant} onClick={() => void exportZip()}>دریافت ZIP</button>
            <button type="button" className="btn btn--style-secondary btn--size-medium" disabled={busy} onClick={() => setPicking(false)}>انصراف</button>
          </div>
        </fieldset>
      )}
      {message && <p role="status" className={styles.message}>{message}</p>}
    </section>
  )
}
