'use client'

import { useEffect, useState } from 'react'
import { productSearchParams, summarizeProduct, type PickerProduct, type ProductSummary } from './_product-summary'

type SearchState = { status: 'idle' | 'loading' | 'ready' | 'error'; results: ProductSummary[]; total: number }

const DEBOUNCE_MS = 250

/** Debounced product search; only runs while the list is open. */
export function useProductSearch(apiBase: string, query: string, enabled: boolean): SearchState {
  const [state, setState] = useState<SearchState>({ status: 'idle', results: [], total: 0 })

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    setState((previous) => ({ ...previous, status: 'loading' }))
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`${apiBase}/products?${productSearchParams(query)}`, {
          credentials: 'include',
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(String(response.status))
        const data = (await response.json()) as { docs?: PickerProduct[]; totalDocs?: number }
        const docs = data.docs ?? []
        setState({ status: 'ready', results: docs.map(summarizeProduct), total: data.totalDocs ?? docs.length })
      } catch (error) {
        if (controller.signal.aborted) return
        setState({ status: 'error', results: [], total: 0 })
      }
    }, query.trim() ? DEBOUNCE_MS : 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [apiBase, query, enabled])

  return state
}

/** Loads the summary of the currently linked product. */
export function useSelectedProduct(apiBase: string, id: number | null, known: ProductSummary | null) {
  const [summary, setSummary] = useState<ProductSummary | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
    if (id == null) {
      setSummary(null)
      return
    }
    if (known?.id === id) {
      setSummary(known)
      return
    }
    const controller = new AbortController()
    const params = productSearchParams('')
    params.delete('sort')
    params.delete('limit')
    fetch(`${apiBase}/products/${id}?${params}`, { credentials: 'include', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status))
        setSummary(summarizeProduct((await response.json()) as PickerProduct))
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [apiBase, id, known])

  return { summary: summary?.id === id ? summary : null, failed }
}
