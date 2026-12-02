import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { Mock } from 'bun:test'
import { call } from '@orpc/server'
import { ActivityFeedOutputSchema, SupplyRequestSchema } from '@persianpart/contract'
import { sdk } from '../lib/payload'
import type { Context } from '../rpc/context'
import { activityFeed } from './activity-feed'
import { supplyRequest } from './supply-request'

const customerContext = {
  user: { id: 10, phone: '09120000000', fullName: 'خریدار تست', role: 'customer' },
  jwtPayload: null,
  req: new Request('http://api.test/rpc'),
} as unknown as Context

function makeSupplyDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 901,
    trackingNumber: 90101,
    requestNumber: '90101',
    status: 'new',
    user: 10,
    product: 55,
    productName: 'آلاوس طوسی مات 60×120',
    productSku: 'ALV-60120',
    productImage: null,
    warehouse: 3,
    warehouseName: 'انبار کارخانه',
    warehouseCode: 'FACTORY',
    productType: 'tile',
    unit: 'm2',
    requestedQuantity: 10,
    packageCount: 7,
    roundedQuantity: 10.08,
    salesFactor: 1.44,
    cartonsPerPallet: 40,
    estimatedUnitPrice: 450000,
    estimatedTotal: 4536000,
    notes: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    responseDueAt: '2026-12-03T10:00:00.000Z',
    reviewStartedAt: null,
    resolvedAt: null,
    cancelledAt: null,
    idempotencyKey: 'hashed-key',
    requestFingerprint: 'fp',
    fingerprintVersion: 1,
    ...overrides,
  }
}

describe('supplyRequest and activityFeed warehouseName propagation', () => {
  let findSpy: Mock<(options: { collection: string; where?: Record<string, unknown> }) => Promise<unknown>>
  let findByIDSpy: Mock<(options: { collection: string; id: number | string }) => Promise<unknown>>
  let createSpy: Mock<(options: { collection: string; data: Record<string, unknown> }) => Promise<unknown>>
  let fetchSpy: Mock<typeof fetch>

  beforeEach(() => {
    findSpy = spyOn(sdk, 'find') as unknown as typeof findSpy
    findByIDSpy = spyOn(sdk, 'findByID') as unknown as typeof findByIDSpy
    createSpy = spyOn(sdk, 'create') as unknown as typeof createSpy
    fetchSpy = spyOn(globalThis, 'fetch') as unknown as typeof fetchSpy
  })

  afterEach(() => {
    findSpy.mockRestore()
    findByIDSpy.mockRestore()
    createSpy.mockRestore()
    fetchSpy.mockRestore()
  })

  test('preview returns inquiry warehouses sorted deterministically by id ascending', async () => {
    findByIDSpy.mockImplementation(async ({ collection }) => {
      if (collection === 'users') {
        return { id: 10, status: 'active', customerType: { id: 1, markupPercent: 0 }, allowedCategories: [] }
      }
      return {
        id: 55,
        isActive: true,
        category: 1,
        productType: 'tile',
        sqmPerCarton: 1.44,
        cartonsPerPallet: 40,
        basePricePerSqm: 500000,
      }
    })

    findSpy.mockImplementation(async ({ where }) => {
      if (JSON.stringify(where).includes('inquiry')) {
        return {
          docs: [
            { warehouse: { id: 8, name: 'انبار جنوب', code: 'SOUTH' } },
            { warehouse: { id: 3, name: 'انبار کارخانه', code: 'FACTORY' } },
            { warehouse: { id: 8, name: 'انبار جنوب', code: 'SOUTH' } },
          ],
        }
      }
      return { docs: [] }
    })

    const preview = await call(
      supplyRequest.preview,
      { productId: 55, requestedQuantity: 10 },
      { context: customerContext }
    )

    expect(preview.eligible).toBe(true)
    expect(preview.warehouses).toEqual([
      { id: 3, name: 'انبار کارخانه', code: 'FACTORY' },
      { id: 8, name: 'انبار جنوب', code: 'SOUTH' },
    ])
  })

  test('submit forwards selected warehouseId and returns warehouseName and warehouseCode', async () => {
    findByIDSpy.mockResolvedValue({
      id: 10,
      status: 'active',
      customerType: { id: 1, markupPercent: 0 },
      allowedCategories: [],
    })
    findSpy.mockResolvedValue({ docs: [] })

    let capturedCreateData: Record<string, unknown> | undefined
    createSpy.mockImplementation(async ({ data }) => {
      capturedCreateData = data
      return makeSupplyDoc({
        warehouse: data.warehouse ?? 3,
        warehouseName: 'انبار کارخانه',
        warehouseCode: 'FACTORY',
      })
    })

    const submitted = await call(
      supplyRequest.submit,
      {
        productId: 55,
        requestedQuantity: 10,
        warehouseId: 3,
        notes: 'تحویل فوری',
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
      },
      { context: customerContext }
    )

    expect(capturedCreateData?.warehouse).toBe(3)
    const parsed = SupplyRequestSchema.parse(submitted)
    expect(parsed.warehouseId).toBe(3)
    expect(parsed.warehouseName).toBe('انبار کارخانه')
    expect(parsed.warehouseCode).toBe('FACTORY')
    expect(parsed.productName).toBe('آلاوس طوسی مات 60×120')
  })

  test('submit without warehouseId (v2) returns CMS-resolved warehouseName and warehouseCode', async () => {
    findByIDSpy.mockResolvedValue({
      id: 10,
      status: 'active',
      customerType: { id: 1, markupPercent: 0 },
      allowedCategories: [],
    })
    findSpy.mockResolvedValue({ docs: [] })

    let capturedCreateData: Record<string, unknown> | undefined
    createSpy.mockImplementation(async ({ data }) => {
      capturedCreateData = data
      return makeSupplyDoc({
        warehouse: 3,
        warehouseName: 'انبار کارخانه',
        warehouseCode: 'FACTORY',
        fingerprintVersion: 2,
      })
    })

    const submitted = await call(
      supplyRequest.submit,
      {
        productId: 55,
        requestedQuantity: 10,
        idempotencyKey: '22222222-2222-4222-8222-222222222222',
      },
      { context: customerContext }
    )

    expect(capturedCreateData?.warehouse).toBeUndefined()
    const parsed = SupplyRequestSchema.parse(submitted)
    expect(parsed.warehouseId).toBe(3)
    expect(parsed.warehouseName).toBe('انبار کارخانه')
    expect(parsed.warehouseCode).toBe('FACTORY')
  })

  test('list and detail return warehouseName and warehouseCode', async () => {
    findByIDSpy.mockResolvedValue({ id: 10, status: 'active' })
    findSpy.mockResolvedValue({
      docs: [makeSupplyDoc()],
      totalDocs: 1,
      totalPages: 1,
    })

    const listed = await call(supplyRequest.list, { page: 1, limit: 20 }, { context: customerContext })
    expect(listed.items[0]?.warehouseName).toBe('انبار کارخانه')
    expect(listed.items[0]?.warehouseCode).toBe('FACTORY')

    const detailed = await call(supplyRequest.detail, { id: 901 }, { context: customerContext })
    expect(detailed.warehouseName).toBe('انبار کارخانه')
    expect(detailed.warehouseCode).toBe('FACTORY')
  })

  test('activityFeed.list preserves warehouseName on supply items', async () => {
    findByIDSpy.mockResolvedValue({ id: 10, status: 'active' })
    fetchSpy.mockResolvedValue(
      Response.json({
        items: [
          {
            kind: 'supply',
            id: 901,
            requestNumber: '90101',
            status: 'new',
            statusLabel: 'ثبت‌شده',
            createdAt: '2026-12-01T10:00:00.000Z',
            estimatedTotal: 4536000,
            productName: 'آلاوس طوسی مات 60×120',
            productImage: null,
            warehouseName: 'انبار کارخانه',
            requestedQuantity: 10,
            roundedQuantity: 10.08,
            unit: 'm2',
            packageCount: 7,
            cartonsPerPallet: 40,
            responseDueAt: '2026-12-03T10:00:00.000Z',
            canCancel: true,
            isOverdue: false,
          },
        ],
        nextCursor: null,
        hasMore: false,
      })
    )

    const feed = await call(activityFeed.list, { filter: 'supply', limit: 20 }, { context: customerContext })
    const parsed = ActivityFeedOutputSchema.parse(feed)
    expect(parsed.items[0]?.kind).toBe('supply')
    if (parsed.items[0]?.kind === 'supply') {
      expect(parsed.items[0].warehouseName).toBe('انبار کارخانه')
    }
  })
})
