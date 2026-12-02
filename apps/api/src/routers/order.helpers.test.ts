import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { Mock } from 'bun:test'
import { CustomerOrderDocumentSchema } from '@persianpart/contract'
import type { Product } from '@persianpart/cms/types'
import { sdk } from '../lib/payload'
import { calculateOrderItemPricing } from './order.helpers'
import { sanitizeOrderForCustomer } from './router.helpers'

describe('calculateOrderItemPricing fullName support', () => {
  let findByIDSpy: Mock<(options: { collection: string; id: number | string }) => Promise<unknown>>

  beforeEach(() => {
    findByIDSpy = spyOn(sdk, 'findByID') as unknown as typeof findByIDSpy
  })

  afterEach(() => {
    findByIDSpy.mockRestore()
  })

  test('uses product.fullName when available for active and inactive products', async () => {
    findByIDSpy.mockResolvedValueOnce({
      id: 11,
      sku: 'TILE-11',
      name: 'آلاوس',
      fullName: 'آلاوس طوسی مات 60×120',
      productType: 'tile',
      sqmPerCarton: 1.44,
      basePricePerSqm: 500000,
      isActive: true,
    } as Partial<Product>)

    const activeItem = await calculateOrderItemPricing(11, 2.5, undefined, 10)
    expect(activeItem.productName).toBe('آلاوس طوسی مات 60×120')
    expect(activeItem.cartonCount).toBe(2)
    expect(activeItem.deliverableArea).toBe(2.88)
    expect(activeItem.unitPrice).toBe(550000)
    expect(activeItem.hasIssues).toBe(false)

    findByIDSpy.mockResolvedValueOnce({
      id: 12,
      sku: 'TILE-12',
      name: 'کلکته',
      fullName: 'کلکته سفید پولیش 80×80',
      productType: 'tile',
      sqmPerCarton: 1.28,
      basePricePerSqm: 600000,
      isActive: false,
    } as Partial<Product>)

    const inactiveItem = await calculateOrderItemPricing(12, 2, undefined, 0)
    expect(inactiveItem.productName).toBe('کلکته سفید پولیش 80×80')
    expect(inactiveItem.hasIssues).toBe(true)
    expect(inactiveItem.issueReason).toContain('کلکته سفید پولیش 80×80')
  })

  test('falls back to product.name when fullName is null or empty', async () => {
    findByIDSpy.mockResolvedValueOnce({
      id: 13,
      sku: 'OTHER-13',
      name: 'چسب کاشی پودری ۲۵ کیلویی',
      fullName: '   ',
      productType: 'other',
      unit: 'bag',
      basePricePerSqm: 120000,
      isActive: true,
    } as Partial<Product>)

    const item = await calculateOrderItemPricing(13, 3, undefined, 0)
    expect(item.productName).toBe('چسب کاشی پودری ۲۵ کیلویی')
  })
})

describe('sanitizeOrderForCustomer', () => {
  test('preserves nationalCode, economicCode, and fullName product snapshot while stripping sensitive fields', () => {
    const rawOrder = {
      id: 55,
      trackingNumber: 55001,
      orderNumber: '55001',
      status: 'pending',
      warehouse: { id: 1, code: 'MAIN', name: 'انبار مرکزی' },
      warehouseName: 'انبار مرکزی',
      warehouseCode: 'MAIN',
      user: {
        id: 10,
        fullName: 'علی رضایی',
        companyName: 'پخش رضایی',
        phone: '09121112233',
        address: 'تهران، خیابان آزادی',
        nationalCode: '0012345678',
        economicCode: '411122233344',
        notes: 'یادداشت محرمانه کارشناس',
        password: 'hashed-password',
        salt: 'secret-salt',
        hash: 'secret-hash',
        resetPasswordToken: 'reset-token',
        customerType: { id: 2, name: 'عمده', markupPercent: 12 },
      },
      items: [
        {
          product: {
            id: 101,
            name: 'آلاوس',
            fullName: 'آلاوس طوسی مات 60×120',
            sku: 'ALV-60120',
            slug: 'alaves-grey-matte',
            width: 60,
            height: 120,
            productType: 'tile',
            unit: 'm2',
            grade: 'grade_1',
            sqmPerCarton: 1.44,
            basePricePerSqm: 400000,
          },
          productName: 'آلاوس طوسی مات 60×120',
          productSku: 'ALV-60120',
          productType: 'tile',
          unit: 'm2',
          salesFactor: 1.44,
          requestedArea: 10,
          cartonCount: 7,
          deliverableArea: 10.08,
          unitPrice: 448000,
          totalPrice: 4515840,
        },
        {
          product: {
            id: 102,
            name: 'ولورا',
            fullName: 'ولورا کرم روشن براق 80×80',
            sku: 'VEL-8080',
            slug: 'velora-cream-glossy',
            basePricePerSqm: 500000,
          },
          productName: null,
          productSku: 'VEL-8080',
          requestedArea: 5,
          cartonCount: 4,
          deliverableArea: 5.12,
          unitPrice: 560000,
          totalPrice: 2867200,
        },
      ],
      subtotal: 7383040,
      discountAmount: 0,
      taxAmount: 0,
      finalTotal: 7383040,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    }

    const sanitized = sanitizeOrderForCustomer(rawOrder)
    const parsed = CustomerOrderDocumentSchema.parse(sanitized)

    expect(typeof parsed.user).toBe('object')
    if (typeof parsed.user === 'object') {
      expect(parsed.user.nationalCode).toBe('0012345678')
      expect(parsed.user.economicCode).toBe('411122233344')
      expect((parsed.user as Record<string, unknown>).notes).toBeUndefined()
      expect((parsed.user as Record<string, unknown>).password).toBeUndefined()
      expect((parsed.user as Record<string, unknown>).salt).toBeUndefined()
      expect((parsed.user as Record<string, unknown>).hash).toBeUndefined()
      expect((parsed.user as Record<string, unknown>).resetPasswordToken).toBeUndefined()
      expect(
        ((parsed.user as Record<string, unknown>).customerType as Record<string, unknown>)?.markupPercent
      ).toBeUndefined()
    }

    expect(parsed.items[0]?.productName).toBe('آلاوس طوسی مات 60×120')
    expect(typeof parsed.items[0]?.product === 'object' ? parsed.items[0].product.name : '').toBe(
      'آلاوس طوسی مات 60×120'
    )
    expect(
      typeof parsed.items[0]?.product === 'object'
        ? (parsed.items[0].product as Record<string, unknown>).basePricePerSqm
        : undefined
    ).toBeUndefined()

    // Fallback when historical item.productName is null
    expect(parsed.items[1]?.productName).toBe('ولورا کرم روشن براق 80×80')
    expect(typeof parsed.items[1]?.product === 'object' ? parsed.items[1].product.name : '').toBe(
      'ولورا کرم روشن براق 80×80'
    )
  })
})
