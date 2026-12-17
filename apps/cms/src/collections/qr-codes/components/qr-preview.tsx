'use client'

import { useState } from 'react'
import { useDocumentInfo, useField } from '@payloadcms/ui'
import styles from './qr-tools.module.css'

export function QrPreview() {
  const { id } = useDocumentInfo()
  const [variant, setVariant] = useState<'premium' | 'compact'>('premium')
  const token = useField<string>({ path: 'token' }).value
  if (!id) return <p dir="rtl" className={styles.muted}>پس از ذخیره، پیش‌نمایش برچسب اینجا نمایش داده می‌شود.</p>
  return (
    <div dir="rtl" className={styles.preview}>
      <strong>پیش‌نمایش برچسب</strong>
      <select aria-label="طرح برچسب" value={variant} onChange={(e) => setVariant(e.target.value === 'compact' ? 'compact' : 'premium')}>
        <option value="premium">لوکس (۶ × ۸ سانتی‌متر)</option>
        <option value="compact">فشرده (۴×۴ سانتی‌متر، بدون متن)</option>
      </select>
      <img src={`/api/qr-codes/preview?id=${id}&variant=${variant}`} alt="پیش‌نمایش برچسب QR" />
      {token && <code dir="ltr" data-selectable="true" className={styles.previewUrl}>{`/Q/${token}`}</code>}
    </div>
  )
}
