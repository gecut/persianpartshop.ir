import { useSyncExternalStore } from 'react'
import { saveDraft } from '@/lib/drafts'
import { toast } from '@/components/feedback/toast'
import type { SupplyWarehouse } from '@/modules/catalog/product-types'

export interface SupplyDraft {
  productId: number
  warehouseId: number | null
  warehouseName?: string | null
  availableWarehouses?: SupplyWarehouse[]
  requestedQuantity: number
  notes: string
  submissionKey: string
  selected?: boolean
  edited?: boolean
  pending?: boolean
}
interface SupplyDraftState { owner: string; draft: SupplyDraft | null; persisted: boolean }
let state: SupplyDraftState = { owner: '', draft: null, persisted: true }
const listeners = new Set<() => void>()
const storageKey = (owner: string) => `persianpart_supply_draft_v1:${owner}`
const emit = () => listeners.forEach(listener => listener())

const isValidWarehouse = (value: unknown): value is SupplyWarehouse => {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return Number.isSafeInteger(item.id) && Number(item.id) > 0 && typeof item.code === 'string' && typeof item.name === 'string' && item.name.trim().length > 0
}

const normalizeWarehouses = (warehouses?: readonly SupplyWarehouse[]): SupplyWarehouse[] => {
  if (!Array.isArray(warehouses)) return []
  const seen = new Set<number>()
  const result: SupplyWarehouse[] = []
  for (const warehouse of warehouses) {
    if (!warehouse || typeof warehouse !== 'object') continue
    const id = Number(warehouse.id)
    const name = typeof warehouse.name === 'string' ? warehouse.name.trim() : ''
    const code = typeof warehouse.code === 'string' ? warehouse.code.trim() : ''
    if (!Number.isSafeInteger(id) || id <= 0 || !name || seen.has(id)) continue
    seen.add(id)
    result.push({ id, code, name })
  }
  return result
}

const resolveWarehouseSelection = (warehouses: readonly SupplyWarehouse[], currentWarehouseId: number | null) => {
  if (warehouses.length === 1) {
    return { warehouseId: warehouses[0]!.id, warehouseName: warehouses[0]!.name }
  }
  if (warehouses.length > 1 && currentWarehouseId !== null) {
    const matched = warehouses.find(warehouse => warehouse.id === currentWarehouseId)
    if (matched) return { warehouseId: matched.id, warehouseName: matched.name }
  }
  return { warehouseId: null, warehouseName: null }
}

const warehousesEqual = (a?: readonly SupplyWarehouse[], b?: readonly SupplyWarehouse[]) => {
  const left = a ?? []
  const right = b ?? []
  if (left.length !== right.length) return false
  return left.every((item, index) => {
    const other = right[index]
    return other !== undefined && item.id === other.id && item.code === other.code && item.name === other.name
  })
}

const valid = (value: unknown): value is SupplyDraft => {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  return (
    Number.isSafeInteger(data.productId) &&
    Number(data.productId) > 0 &&
    (data.warehouseId === null || (Number.isSafeInteger(data.warehouseId) && Number(data.warehouseId) > 0)) &&
    (data.warehouseName === undefined || data.warehouseName === null || typeof data.warehouseName === 'string') &&
    (data.availableWarehouses === undefined || (Array.isArray(data.availableWarehouses) && data.availableWarehouses.every(isValidWarehouse))) &&
    typeof data.requestedQuantity === 'number' &&
    Number.isFinite(data.requestedQuantity) &&
    typeof data.notes === 'string' &&
    typeof data.submissionKey === 'string' &&
    /^[0-9a-f-]{36}$/i.test(data.submissionKey) &&
    (data.pending === undefined || typeof data.pending === 'boolean') &&
    (data.selected === undefined || typeof data.selected === 'boolean') &&
    (data.edited === undefined || typeof data.edited === 'boolean')
  )
}
const persist = () => {
  if (!state.owner) return true
  if (state.draft) return saveDraft(storageKey(state.owner), state.draft)
  try { localStorage.removeItem(storageKey(state.owner)); return true } catch { return false }
}
export const supplyDraftStore = {
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener) },
  getSnapshot: () => state,
  setOwner(owner: string) {
    if (owner === state.owner) return
    let draft: SupplyDraft | null = null
    if (owner) {
      try { const saved: unknown = JSON.parse(localStorage.getItem(storageKey(owner)) ?? 'null'); if (valid(saved)) draft = saved } catch { /* Invalid storage is ignored. */ }
    }
    state = { owner, draft, persisted: true }; emit()
  },
  open(productId: number, warehouses?: readonly SupplyWarehouse[]) {
    if (!state.owner) return false
    if (state.draft?.pending && state.draft.productId !== productId) { toast.warning('ثبت نامطمئن', 'ابتدا نتیجه درخواست قبلی را پیگیری کنید.'); return false }
    if (state.draft && state.draft.productId !== productId && (state.draft.edited ?? (state.draft.requestedQuantity !== 1 || !!state.draft.notes.trim())) && !window.confirm('پیش‌نویس قبلی جایگزین شود؟')) return false
    const normalized = normalizeWarehouses(warehouses)
    if (state.draft?.productId !== productId) {
      const { warehouseId, warehouseName } = resolveWarehouseSelection(normalized, null)
      state = {
        ...state,
        draft: {
          productId,
          warehouseId,
          warehouseName,
          availableWarehouses: normalized,
          requestedQuantity: 1,
          notes: '',
          selected: true,
          edited: false,
          submissionKey: crypto.randomUUID(),
        },
      }
      state = { ...state, persisted: persist() }; emit()
      return true
    }

    let next = state.draft
    let changed = false
    if (!next.pending && normalized.length > 0) {
      const { warehouseId, warehouseName } = resolveWarehouseSelection(normalized, next.warehouseId)
      if (!warehousesEqual(next.availableWarehouses, normalized) || next.warehouseId !== warehouseId || (next.warehouseName ?? null) !== warehouseName) {
        next = {
          ...next,
          availableWarehouses: normalized,
          warehouseId,
          warehouseName,
          ...(warehouseId !== next.warehouseId ? { submissionKey: crypto.randomUUID() } : {}),
        }
        changed = true
      }
    }
    if (next.selected === false) {
      next = { ...next, selected: true }
      changed = true
    }
    if (changed) {
      state = { ...state, draft: next }
      state = { ...state, persisted: persist() }; emit()
    }
    return true
  },
  syncWarehouses(productId: number, warehouses: readonly SupplyWarehouse[]) {
    const draft = state.draft
    if (!draft || draft.productId !== productId || draft.pending) return false
    const availableWarehouses = normalizeWarehouses(warehouses)
    const { warehouseId, warehouseName } = resolveWarehouseSelection(availableWarehouses, draft.warehouseId)
    if (
      warehousesEqual(draft.availableWarehouses, availableWarehouses) &&
      draft.warehouseId === warehouseId &&
      (draft.warehouseName ?? null) === warehouseName
    ) {
      return false
    }
    const next: SupplyDraft = {
      ...draft,
      availableWarehouses,
      warehouseId,
      warehouseName,
      ...(warehouseId !== draft.warehouseId ? { submissionKey: crypto.randomUUID() } : {}),
    }
    state = { ...state, draft: next }
    state = { ...state, persisted: persist() }; emit()
    return true
  },
  discard() {
    if (state.draft?.pending) { toast.warning('ثبت نامطمئن', 'ابتدا نتیجه درخواست قبلی را پیگیری کنید.'); return false }
    if (!state.draft) return true
    const previous = state
    state = { ...state, draft: null }
    if (!persist()) {
      state = { ...previous, persisted: false }; emit()
      toast.warning('حذف پیش‌نویس ممکن نشد', 'فضای ذخیره‌سازی را بررسی کنید و دوباره تلاش کنید.')
      return false
    }
    state = { ...state, persisted: true }; emit()
    return true
  },
  deselect() {
    if (!state.draft) return
    state = { ...state, draft: { ...state.draft, selected: false } }; state = { ...state, persisted: persist() }; emit()
  },
  update(change: Partial<Pick<SupplyDraft, 'warehouseId' | 'warehouseName' | 'requestedQuantity' | 'notes'>>) {
    const draft = state.draft
    if (!draft) return false
    if (draft.pending) return false
    const resolvedWarehouseName =
      change.warehouseId !== undefined
        ? change.warehouseName ??
          draft.availableWarehouses?.find(warehouse => warehouse.id === change.warehouseId)?.name ??
          null
        : draft.warehouseName ?? null
    const next: SupplyDraft = {
      ...draft,
      ...change,
      warehouseName: resolvedWarehouseName,
      edited: true,
    }
    if (
      next.warehouseId === draft.warehouseId &&
      next.warehouseName === draft.warehouseName &&
      next.requestedQuantity === draft.requestedQuantity &&
      next.notes === draft.notes
    ) {
      return true
    }
    if (
      next.warehouseId !== draft.warehouseId ||
      next.requestedQuantity !== draft.requestedQuantity ||
      next.notes.trim() !== draft.notes.trim()
    ) {
      next.submissionKey = crypto.randomUUID()
    }
    state = { ...state, draft: next }; state = { ...state, persisted: persist() }; emit(); return true
  },
  retryPersist() { state = { ...state, persisted: persist() }; emit() },
  markPending(owner: string, key: string) {
    if (state.owner !== owner || state.draft?.submissionKey !== key) return false
    state = { ...state, draft: { ...state.draft, pending: true } }
    const persisted = persist()
    state = { ...state, persisted }; emit()
    return persisted
  },
  clearPending(owner: string, key: string) {
    if (state.owner !== owner || state.draft?.submissionKey !== key) return
    state = { ...state, draft: { ...state.draft, pending: false } }
    state = { ...state, persisted: persist() }; emit()
  },
  clearIfCurrent(owner: string, key: string) {
    if (state.owner !== owner || state.draft?.submissionKey !== key) return
    state = { ...state, draft: null }; state = { ...state, persisted: persist() }; emit()
  },
}
export const useSupplyDraft = () => useSyncExternalStore(supplyDraftStore.subscribe, supplyDraftStore.getSnapshot, supplyDraftStore.getSnapshot)

if (typeof window !== 'undefined') {
  window.addEventListener('persianpart:flush-drafts', event => {
    if (!persist() && event instanceof CustomEvent) event.detail.fail()
  })
  window.addEventListener('persianpart:discard-drafts', event => {
    if (event instanceof CustomEvent && event.detail === state.owner) { state = { owner: '', draft: null, persisted: true }; emit() }
  })
}
