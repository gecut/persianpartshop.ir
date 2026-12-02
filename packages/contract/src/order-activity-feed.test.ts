import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ActivityFeedItemSchema } from './activity-feed'
import { CustomerOrderDocumentSchema } from './order'

const baseOrder = {
  id: 101,
  orderNumber: 'ORD-101',
  status: 'pending' as const,
  warehouse: { id: 1, code: 'WH-1', name: 'انبار مرکزی' },
  warehouseName: 'انبار مرکزی',
  warehouseCode: 'WH-1',
  user: {
    id: 12,
    fullName: 'علی رضایی',
    companyName: 'بازرگانی رضایی',
    phone: '09123456789',
    address: 'تهران',
  },
  items: [
    {
      product: 55,
      productName: 'کاشی تست سفید مات ۶۰×۱۲۰',
      productSku: 'TILE-55',
      productType: 'tile',
      unit: 'm2',
      salesFactor: 1.44,
      cartonsPerPallet: 30,
      requestedArea: 10,
      cartonCount: 7,
      deliverableArea: 10.08,
      unitPrice: 250000,
      totalPrice: 2520000,
    },
  ],
  subtotal: 2520000,
  finalTotal: 2520000,
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T10:00:00.000Z',
}

test('CustomerOrderDocumentSchema accepts nationalCode and economicCode on populated user', () => {
  const withCodes = CustomerOrderDocumentSchema.parse({
    ...baseOrder,
    user: {
      ...baseOrder.user,
      nationalCode: '0012345678',
      economicCode: '411122233344',
    },
  })
  assert.equal(typeof withCodes.user, 'object')
  if (typeof withCodes.user === 'object') {
    assert.equal(withCodes.user.nationalCode, '0012345678')
    assert.equal(withCodes.user.economicCode, '411122233344')
  }

  const withNullCodes = CustomerOrderDocumentSchema.parse({
    ...baseOrder,
    user: {
      ...baseOrder.user,
      nationalCode: null,
      economicCode: null,
    },
  })
  if (typeof withNullCodes.user === 'object') {
    assert.equal(withNullCodes.user.nationalCode, null)
    assert.equal(withNullCodes.user.economicCode, null)
  }

  const withoutCodes = CustomerOrderDocumentSchema.parse(baseOrder)
  if (typeof withoutCodes.user === 'object') {
    assert.equal(withoutCodes.user.nationalCode, undefined)
    assert.equal(withoutCodes.user.economicCode, undefined)
  }

  const withNumericUser = CustomerOrderDocumentSchema.parse({
    ...baseOrder,
    user: 12,
  })
  assert.equal(withNumericUser.user, 12)

  assert.equal(
    CustomerOrderDocumentSchema.safeParse({
      ...baseOrder,
      user: {
        ...baseOrder.user,
        nationalCode: 12345,
      },
    }).success,
    false,
  )
})

const baseSupplyFeedItem = {
  kind: 'supply' as const,
  id: 201,
  requestNumber: 'SUP-201',
  status: 'new' as const,
  statusLabel: 'جدید',
  createdAt: '2026-11-30T10:00:00.000Z',
  estimatedTotal: 5000000,
  productName: 'کاشی تست سفید مات ۶۰×۱۲۰',
  productImage: null,
  requestedQuantity: 20,
  roundedQuantity: 20.16,
  unit: 'm2',
  packageCount: 14,
  cartonsPerPallet: 30,
  responseDueAt: '2026-12-01T10:00:00.000Z',
  canCancel: true,
  isOverdue: false,
}

test('ActivityFeedItemSchema supply variant accepts warehouseName string, null, or omitted', () => {
  const withWarehouse = ActivityFeedItemSchema.parse({
    ...baseSupplyFeedItem,
    warehouseName: 'انبار کارخانه',
  })
  assert.equal(withWarehouse.kind, 'supply')
  if (withWarehouse.kind === 'supply') {
    assert.equal(withWarehouse.warehouseName, 'انبار کارخانه')
  }

  const withNullWarehouse = ActivityFeedItemSchema.parse({
    ...baseSupplyFeedItem,
    warehouseName: null,
  })
  if (withNullWarehouse.kind === 'supply') {
    assert.equal(withNullWarehouse.warehouseName, null)
  }

  const withoutWarehouse = ActivityFeedItemSchema.parse(baseSupplyFeedItem)
  if (withoutWarehouse.kind === 'supply') {
    assert.equal(withoutWarehouse.warehouseName, undefined)
  }

  assert.equal(
    ActivityFeedItemSchema.safeParse({
      ...baseSupplyFeedItem,
      warehouseName: 123,
    }).success,
    false,
  )
})
