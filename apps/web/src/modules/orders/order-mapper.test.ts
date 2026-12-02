import { describe, expect, test } from 'bun:test'
import type { CustomerOrderDocument } from '@persianpart/contract'
import { mapDocToOrder } from './order-mapper'

const doc: CustomerOrderDocument = {
  id: 1,
  orderNumber: '1405090317',
  status: 'pending',
  warehouse: 1,
  user: {
    id: 1,
    fullName: 'رضا محمدی',
    phone: '09121234567',
  },
  items: [
    {
      product: 7,
      productName: 'کاشی',
      requestedArea: 40,
      cartonCount: 28,
      deliverableArea: 40.32,
      unitPrice: 485000,
      totalPrice: 19555200,
    },
  ],
  subtotal: 19555200,
  finalTotal: 19555200,
  createdAt: '2026-11-24T09:42:00.000Z',
  updatedAt: '2026-11-24T09:42:00.000Z',
}

describe('mapDocToOrder', () => {
  test('copies item quantities verbatim', () => {
    expect(mapDocToOrder(doc).items[0]).toMatchObject({
      cartonCount: 28,
      deliverableArea: 40.32,
      requestedArea: 40,
      unitPrice: 485000,
      totalPrice: 19555200,
    })
  })

  test('empty company name stays empty', () => expect(mapDocToOrder(doc).storeName).toBe(''))

  test('null tax/discount become 0', () =>
    expect(mapDocToOrder({ ...doc, taxAmount: null, discountAmount: null })).toMatchObject({
      taxAmount: 0,
      discountAmount: 0,
    }))

  test('finalTotal 0 is kept, not replaced by subtotal', () =>
    expect(mapDocToOrder({ ...doc, finalTotal: 0 }).finalTotal).toBe(0))

  test('missing notes become empty string', () =>
    expect(mapDocToOrder({ ...doc, notes: null }).notes).toBe(''))

  test('maps non-empty nationalCode and economicCode and omits blanks', () => {
    const withCodes = mapDocToOrder({
      ...doc,
      user: {
        id: 1,
        fullName: 'رضا محمدی',
        phone: '09121234567',
        nationalCode: ' 0012345678 ',
        economicCode: '411122233344',
      },
    })
    expect(withCodes.nationalCode).toBe('0012345678')
    expect(withCodes.economicCode).toBe('411122233344')

    const withBlankCodes = mapDocToOrder({
      ...doc,
      user: {
        id: 1,
        fullName: 'رضا محمدی',
        phone: '09121234567',
        nationalCode: '   ',
        economicCode: null,
      },
    })
    expect(withBlankCodes.nationalCode).toBeUndefined()
    expect(withBlankCodes.economicCode).toBeUndefined()
  })

  test('preserves dimension for legacy items and uses fullName fallback when item productName is blank', () => {
    const mapped = mapDocToOrder({
      ...doc,
      items: [
        {
          product: {
            id: 7,
            name: 'کاشی ولورا',
            sku: 'VAL-1',
            slug: 'valora',
            width: 60,
            height: 120,
            productType: 'tile',
          },
          productName: 'کاشی ولورا کرم',
          requestedArea: 10,
          cartonCount: 5,
          deliverableArea: 10.8,
          unitPrice: 500000,
          totalPrice: 5400000,
        },
        {
          product: {
            id: 8,
            name: 'کاشی آلبا',
            fullName: 'کاشی آلبا سفید براق ۶۰×۱۲۰',
            sku: 'ALB-1',
            slug: 'alba',
            width: 60,
            height: 120,
            productType: 'tile',
          } as CustomerOrderDocument['items'][number]['product'],
          productName: '   ',
          requestedArea: 10,
          cartonCount: 5,
          deliverableArea: 10.8,
          unitPrice: 500000,
          totalPrice: 5400000,
        },
      ],
    })

    expect(mapped.items[0]?.productName).toBe('کاشی ولورا کرم')
    expect(mapped.items[0]?.dimension).toBe('60×120')
    expect(mapped.items[1]?.productName).toBe('کاشی آلبا سفید براق ۶۰×۱۲۰')
    expect(mapped.items[1]?.dimension).toBe('60×120')
  })
})
