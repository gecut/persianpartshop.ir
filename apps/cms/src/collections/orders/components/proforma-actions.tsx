'use client'

import { useState } from 'react'
import { Button, toast, useDocumentInfo, useFormModified } from '@payloadcms/ui'
import { isCancelledOrderStatus } from '../_cancelled-status'
import { canPrintEmbeddedPdf, fetchPdf, printPdf } from './_print-pdf'

export function ProformaActions() {
  const { id, savedDocumentData } = useDocumentInfo()
  const modified = useFormModified()
  const [printing, setPrinting] = useState(false)

  if (!id || isCancelledOrderStatus(savedDocumentData?.status)) return null

  const url = `/api/orders/proforma-pdf?id=${encodeURIComponent(id)}`
  // The PDF is built from the saved order, so unsaved edits would be missing from it.
  const tooltip = modified ? 'ابتدا تغییرات سفارش را ذخیره کنید' : undefined
  const openPdf = () => window.open(url, '_blank', 'noopener')

  async function print() {
    if (!canPrintEmbeddedPdf(navigator)) {
      openPdf()
      return
    }
    setPrinting(true)
    try {
      await printPdf(await fetchPdf(url))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'چاپ پیش‌فاکتور ممکن نشد.')
    } finally {
      setPrinting(false)
    }
  }

  return (
    <>
      <Button buttonStyle="secondary" size="medium" margin={false} disabled={modified || printing} tooltip={tooltip} onClick={() => void print()}>
        {printing ? 'در حال آماده‌سازی…' : 'چاپ پیش‌فاکتور'}
      </Button>
      <Button buttonStyle="secondary" size="medium" margin={false} disabled={modified} tooltip={tooltip} onClick={openPdf} aria-label="مشاهده و دانلود PDF پیش‌فاکتور">
        PDF
      </Button>
    </>
  )
}
