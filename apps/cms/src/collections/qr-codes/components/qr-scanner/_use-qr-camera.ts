'use client'

import { useEffect, useRef, useState } from 'react'
import { createFrameDecoder } from './_qr-decoder'

export type CameraState = 'starting' | 'scanning' | 'paused' | 'unsupported' | 'denied' | 'error'

const SCAN_INTERVAL_MS = 180

/**
 * Opens the rear camera while `active` and calls `onDecode` with each decoded
 * text. The loop pauses while `paused` is true (e.g. during a lookup) so the
 * same label is not resolved twice. The stream is always stopped on cleanup.
 */
export function useQrCamera(active: boolean, paused: boolean, onDecode: (text: string) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [state, setState] = useState<CameraState>('starting')
  const pausedRef = useRef(paused)
  const onDecodeRef = useRef(onDecode)

  useEffect(() => {
    pausedRef.current = paused
    onDecodeRef.current = onDecode
  })

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    async function start() {
      setState('starting')
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setState('unsupported')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        })
      } catch (error) {
        if (cancelled) return
        const name = error instanceof DOMException ? error.name : ''
        setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error')
        return
      }
      const video = videoRef.current
      if (cancelled || !video) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      video.srcObject = stream
      await video.play().catch(() => undefined)
      const decode = await createFrameDecoder().catch(() => null)
      if (cancelled) return
      if (!decode) {
        setState('error')
        return
      }
      setState('scanning')

      const tick = async () => {
        if (cancelled) return
        if (!pausedRef.current && video.readyState >= 2 && video.videoWidth > 0) {
          const text = await decode(video, video.videoWidth, video.videoHeight).catch(() => null)
          if (text && !cancelled && !pausedRef.current) onDecodeRef.current(text)
        }
        timer = setTimeout(() => void tick(), SCAN_INTERVAL_MS)
      }
      void tick()
    }

    void start()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
      if (videoRef.current) videoRef.current.srcObject = null
    }
  }, [active])

  return { videoRef, state }
}

/** Decodes a still photo — the fallback when live camera access is unavailable. */
export async function decodeImageFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file)
  try {
    const decode = await createFrameDecoder()
    return await decode(bitmap, bitmap.width, bitmap.height)
  } finally {
    bitmap.close()
  }
}
