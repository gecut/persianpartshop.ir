'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useConfig } from '@payloadcms/ui'
import { extractScanToken } from '../../_scan-token'
import { decodeImageFile, useQrCamera, type CameraState } from './_use-qr-camera'
import styles from './qr-scanner.module.css'

type Notice = { tone: 'info' | 'error'; text: string } | null

const CAMERA_HINT: Record<CameraState, string> = {
  starting: 'در حال روشن کردن دوربین…',
  scanning: 'برچسب QR را داخل کادر نگه دارید.',
  paused: 'در حال جست‌وجوی کد…',
  unsupported: 'این مرورگر به دوربین دسترسی نمی‌دهد. از «عکس برچسب» یا واردکردن توکن استفاده کنید.',
  denied: 'اجازهٔ دوربین داده نشد. از تنظیمات مرورگر اجازه دهید یا از «عکس برچسب» استفاده کنید.',
  error: 'دوربین در دسترس نیست. از «عکس برچسب» یا واردکردن توکن استفاده کنید.',
}

function CameraIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7 12h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export function QrScanner() {
  const router = useRouter()
  const { config } = useConfig()
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const lastRejectedRef = useRef('')
  const [open, setOpen] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const [manual, setManual] = useState('')

  const apiBase = `${config.serverURL ?? ''}${config.routes.api}`
  const adminBase = `${config.serverURL ?? ''}${config.routes.admin}`

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  async function resolve(text: string) {
    const token = extractScanToken(text)
    if (!token) {
      if (lastRejectedRef.current !== text) {
        lastRejectedRef.current = text
        setNotice({ tone: 'error', text: 'این کد متعلق به برچسب‌های پرشین‌پارت نیست.' })
      }
      return
    }
    setLookingUp(true)
    setNotice({ tone: 'info', text: `کد ${token} پیدا شد؛ در حال بازکردن…` })
    try {
      const params = new URLSearchParams({ 'where[token][equals]': token, limit: '1', depth: '0', 'select[token]': 'true' })
      const response = await fetch(`${apiBase}/qr-codes?${params}`, { credentials: 'include' })
      if (!response.ok) throw new Error(String(response.status))
      const data = (await response.json()) as { docs?: Array<{ id: number | string }> }
      const id = data.docs?.[0]?.id
      if (id == null) {
        lastRejectedRef.current = text
        setNotice({ tone: 'error', text: `کدی با توکن ${token} در سامانه ثبت نشده است.` })
        setLookingUp(false)
        return
      }
      navigator.vibrate?.(40)
      setOpen(false)
      router.push(`${adminBase}/collections/qr-codes/${id}`)
    } catch {
      setNotice({ tone: 'error', text: 'جست‌وجوی کد ممکن نشد. اتصال را بررسی و دوباره تلاش کنید.' })
      setLookingUp(false)
    }
  }

  const { videoRef, state } = useQrCamera(open, lookingUp, (text) => void resolve(text))
  const shownState: CameraState = lookingUp && state === 'scanning' ? 'paused' : state
  const cameraFailed = state === 'unsupported' || state === 'denied' || state === 'error'

  async function onPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const text = await decodeImageFile(file).catch(() => null)
    if (!text) {
      setNotice({ tone: 'error', text: 'در این عکس QR خوانا پیدا نشد. نزدیک‌تر و با نور بهتر عکس بگیرید.' })
      return
    }
    lastRejectedRef.current = ''
    await resolve(text)
  }

  function onManualSubmit(event: React.FormEvent) {
    event.preventDefault()
    lastRejectedRef.current = ''
    void resolve(manual)
  }

  function openScanner() {
    setNotice(null)
    setManual('')
    setLookingUp(false)
    lastRejectedRef.current = ''
    setOpen(true)
  }

  return (
    <div className={styles.bar} dir="rtl">
      <div className={styles.barText}>
        <strong>اسکن برچسب</strong>
        <span>QR روی برچسب را اسکن کنید تا صفحهٔ ویرایش همان کد باز شود.</span>
      </div>
      <button type="button" className={`btn btn--style-primary btn--size-medium ${styles.trigger}`} onClick={openScanner}>
        <CameraIcon />
        <span>اسکن QR</span>
      </button>

      <dialog ref={dialogRef} className={styles.dialog} onClose={() => setOpen(false)} aria-labelledby="qr-scanner-title">
        {open && (
          <div className={styles.sheet} dir="rtl">
            <header className={styles.header}>
              <h2 id="qr-scanner-title">اسکن برچسب QR</h2>
              <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="بستن">
                ×
              </button>
            </header>

            <div className={styles.viewport} data-state={shownState}>
              <video ref={videoRef} className={styles.video} muted playsInline autoPlay aria-hidden="true" />
              {!cameraFailed && <div className={styles.frame} aria-hidden="true"><span /></div>}
              {cameraFailed && <div className={styles.fallbackArt} aria-hidden="true"><CameraIcon /></div>}
            </div>

            <p className={styles.hint} role="status" aria-live="polite">{CAMERA_HINT[shownState]}</p>
            {notice && (
              <p className={styles.notice} data-tone={notice.tone} role={notice.tone === 'error' ? 'alert' : 'status'}>
                {notice.text}
              </p>
            )}

            <div className={styles.actions}>
              <button type="button" className="btn btn--style-secondary btn--size-medium" onClick={() => fileRef.current?.click()} disabled={lookingUp}>
                عکس برچسب
              </button>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onPhoto(e)} />
            </div>

            <form className={styles.manual} onSubmit={onManualSubmit}>
              <label htmlFor="qr-scanner-token">یا توکن ۸ نویسه‌ای روی برچسب را وارد کنید</label>
              <div className={styles.manualRow}>
                <input
                  id="qr-scanner-token"
                  dir="ltr"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={64}
                  placeholder="ABCD2345"
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                />
                <button type="submit" className="btn btn--style-primary btn--size-medium" disabled={lookingUp || !manual.trim()}>
                  باز کن
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>
    </div>
  )
}
