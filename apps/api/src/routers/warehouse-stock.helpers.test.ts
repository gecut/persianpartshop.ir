import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { Mock } from 'bun:test'
import type { Product } from '@persianpart/cms/types'
import { sdk } from '../lib/payload'
import { attachWarehouseStock } from './warehouse-stock.helpers'

type FindOptions = {
  collection: string
  select?: Record<string, boolean>
  where?: Record<string, unknown>
  depth?: number
  sort?: string
  page?: number
}

type FindResult = {
  docs: Array<Record<string, unknown>>
  hasNextPage?: boolean
}

function makeProduct(id: number, overrides: Partial<Product> = {}): Product {
  return {
    id,
    sku: `SKU-${id}`,
    name: `کالای ${id}`,
    fullName: `کالای ${id} سفید مات 60×120`,
    slug: `product-${id}`,
    productType: 'tile',
    sqmPerCarton: 1.44,
    basePricePerSqm: 450000,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  } as unknown as Product
}

describe('attachWarehouseStock', () => {
  let findSpy: Mock<(options: FindOptions) => Promise<FindResult>>
  const recordedCalls: FindOptions[] = []

  beforeEach(() => {
    recordedCalls.length = 0
    findSpy = spyOn(sdk, 'find') as unknown as typeof findSpy
  })

  afterEach(() => {
    findSpy.mockRestore()
  })

  test('attaches deduplicated supplyWarehouses sorted by warehouse id ascending alongside hasSupplySource', async () => {
    findSpy.mockImplementation(async (options) => {
      recordedCalls.push(options)
      const isInquiry = JSON.stringify(options.where).includes('inquiry')
      if (!isInquiry) {
        return {
          docs: [{ product: 1, warehouse: 10, inventorySqm: 28.8 }],
          hasNextPage: false,
        }
      }
      return {
        docs: [
          { product: 1, warehouse: { id: 9, code: 'WH-09', name: 'انبار مرکزی' } },
          { product: 1, warehouse: { id: 3, code: 'WH-03', name: 'انبار کارخانه' } },
          // Duplicate warehouse row should be deduplicated
          { product: 1, warehouse: { id: 9, code: 'WH-09', name: 'انبار مرکزی' } },
          { product: 2, warehouse: { id: 5, code: 'WH-05', name: 'انبار غرب' } },
        ],
        hasNextPage: false,
      }
    })

    const attached = await attachWarehouseStock([makeProduct(1), makeProduct(2), makeProduct(3)])

    const inquiryQuery = recordedCalls.find((c) => JSON.stringify(c.where).includes('inquiry'))
    expect(inquiryQuery?.depth).toBe(1)
    expect(inquiryQuery?.select).toEqual({ product: true, warehouse: true })

    expect(attached[0]?.hasSupplySource).toBe(true)
    expect(attached[0]?.supplyWarehouses).toEqual([
      { id: 3, code: 'WH-03', name: 'انبار کارخانه' },
      { id: 9, code: 'WH-09', name: 'انبار مرکزی' },
    ])
    expect(attached[0]?.inventorySqm).toBe(28.8)

    expect(attached[1]?.hasSupplySource).toBe(true)
    expect(attached[1]?.supplyWarehouses).toEqual([
      { id: 5, code: 'WH-05', name: 'انبار غرب' },
    ])

    expect(attached[2]?.hasSupplySource).toBe(false)
    expect(attached[2]?.supplyWarehouses).toEqual([])
  })

  test('returns empty array when products list is empty without querying CMS', async () => {
    const attached = await attachWarehouseStock([])
    expect(attached).toEqual([])
    expect(recordedCalls).toHaveLength(0)
  })
})
