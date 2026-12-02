import { beforeAll, beforeEach, describe, expect, test } from 'bun:test'

const storage = new Map<string, string>()
const target = new EventTarget()

beforeAll(() => {
  Object.assign(globalThis, {
    window: Object.assign(target, {
      location: { origin: 'http://localhost', href: 'http://localhost/' },
      confirm: () => true,
      setTimeout,
      clearTimeout,
    }),
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value)
      },
      removeItem: (key: string) => {
        storage.delete(key)
      },
      key: (index: number) => [...storage.keys()][index] ?? null,
      get length() {
        return storage.size
      },
    },
  })
})

describe('supplyDraftStore warehouse selection and persistence', () => {
  beforeEach(async () => {
    storage.clear()
    const { supplyDraftStore } = await import('./supply-request-draft')
    supplyDraftStore.setOwner('')
    supplyDraftStore.setOwner('user-1')
  })

  test('auto-selects single warehouse when opening a product and leaves edited false', async () => {
    const { supplyDraftStore } = await import('./supply-request-draft')
    const opened = supplyDraftStore.open(101, [
      { id: 5, code: 'WH-5', name: 'انبار کارخانه' },
    ])
    expect(opened).toBe(true)

    const { draft } = supplyDraftStore.getSnapshot()
    expect(draft?.productId).toBe(101)
    expect(draft?.warehouseId).toBe(5)
    expect(draft?.warehouseName).toBe('انبار کارخانه')
    expect(draft?.availableWarehouses).toEqual([
      { id: 5, code: 'WH-5', name: 'انبار کارخانه' },
    ])
    expect(draft?.edited).toBe(false)
  })

  test('leaves warehouseId null when multiple warehouses exist until user selects one', async () => {
    const { supplyDraftStore } = await import('./supply-request-draft')
    supplyDraftStore.open(102, [
      { id: 1, code: 'WH-1', name: 'انبار کارخانه' },
      { id: 2, code: 'WH-2', name: 'انبار مرکزی' },
    ])

    let snapshot = supplyDraftStore.getSnapshot()
    expect(snapshot.draft?.warehouseId).toBeNull()
    expect(snapshot.draft?.warehouseName).toBeNull()
    const initialKey = snapshot.draft?.submissionKey

    supplyDraftStore.update({ warehouseId: 2 })
    snapshot = supplyDraftStore.getSnapshot()
    expect(snapshot.draft?.warehouseId).toBe(2)
    expect(snapshot.draft?.warehouseName).toBe('انبار مرکزی')
    expect(snapshot.draft?.submissionKey).not.toBe(initialKey)
  })

  test('syncWarehouses preserves valid selection, drops removed warehouse, and ignores pending drafts', async () => {
    const { supplyDraftStore } = await import('./supply-request-draft')
    supplyDraftStore.open(103, [
      { id: 1, code: 'WH-1', name: 'انبار یک' },
      { id: 2, code: 'WH-2', name: 'انبار دو' },
    ])
    supplyDraftStore.update({ warehouseId: 2 })

    // Still present: keeps selection and updates warehouseName if renamed
    supplyDraftStore.syncWarehouses(103, [
      { id: 1, code: 'WH-1', name: 'انبار یک' },
      { id: 2, code: 'WH-2', name: 'انبار دو جدید' },
    ])
    expect(supplyDraftStore.getSnapshot().draft?.warehouseId).toBe(2)
    expect(supplyDraftStore.getSnapshot().draft?.warehouseName).toBe('انبار دو جدید')

    // Removed from active list -> resets selection to null
    supplyDraftStore.syncWarehouses(103, [
      { id: 1, code: 'WH-1', name: 'انبار یک' },
      { id: 3, code: 'WH-3', name: 'انبار سه' },
    ])
    expect(supplyDraftStore.getSnapshot().draft?.warehouseId).toBeNull()
    expect(supplyDraftStore.getSnapshot().draft?.warehouseName).toBeNull()

    // Narrowed to 1 active warehouse -> auto-selects it
    supplyDraftStore.syncWarehouses(103, [
      { id: 3, code: 'WH-3', name: 'انبار سه' },
    ])
    expect(supplyDraftStore.getSnapshot().draft?.warehouseId).toBe(3)
    expect(supplyDraftStore.getSnapshot().draft?.warehouseName).toBe('انبار سه')

    // Pending draft cannot be mutated by syncWarehouses
    const key = supplyDraftStore.getSnapshot().draft!.submissionKey
    supplyDraftStore.markPending('user-1', key)
    const changed = supplyDraftStore.syncWarehouses(103, [
      { id: 1, code: 'WH-1', name: 'انبار یک' },
    ])
    expect(changed).toBe(false)
    expect(supplyDraftStore.getSnapshot().draft?.warehouseId).toBe(3)
  })

  test('restores legacy drafts without availableWarehouses/warehouseName from localStorage', async () => {
    const { supplyDraftStore } = await import('./supply-request-draft')
    const legacyKey = 'persianpart_supply_draft_v1:user-legacy'
    storage.set(
      legacyKey,
      JSON.stringify({
        productId: 205,
        warehouseId: null,
        requestedQuantity: 4,
        notes: 'توضیح',
        submissionKey: '11111111-1111-4111-8111-111111111111',
      }),
    )

    supplyDraftStore.setOwner('user-legacy')
    expect(supplyDraftStore.getSnapshot().draft?.productId).toBe(205)

    // Syncing from preview populates and auto-selects single warehouse
    supplyDraftStore.syncWarehouses(205, [
      { id: 9, code: 'WH-9', name: 'انبار تبریز' },
    ])
    expect(supplyDraftStore.getSnapshot().draft?.warehouseId).toBe(9)
    expect(supplyDraftStore.getSnapshot().draft?.warehouseName).toBe('انبار تبریز')
    expect(supplyDraftStore.getSnapshot().draft?.requestedQuantity).toBe(4)
  })
})
