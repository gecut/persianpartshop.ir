'use client'

import { useDocumentInfo, useField } from '@payloadcms/ui'
import styles from './qr-tools.module.css'

export function QrPreview() {
  const { id } = useDocumentInfo()
  const token = useField<string>({ path: 'token' }).value
  if (!id) return <p dir="rtl" className={styles.muted}>پس از ذخیره، پیش‌نمایش برچسب اینجا نمایش داده می‌شود.</p>
  return (
    <div dir="rtl" className={styles.preview}>
      <strong>پیش‌نمایش برچسب (۶ × ۸ سانتی‌متر)</strong>
      <img src={`/api/qr-codes/preview?id=${id}`} alt="پیش‌نمایش برچسب QR" />
      {token && <code dir="ltr" data-selectable="true" className={styles.previewUrl}>{`/Q/${token}`}</code>}
    </div>
  )
}
