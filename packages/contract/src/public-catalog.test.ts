import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CatalogCriteriaSchema,
  CatalogSettingsSchema,
  StoredCatalogSettingsSchema,
  PublicCatalogBrowseSchema,
  PublicCatalogFacetsSchema,
  PublicCatalogFamilyOptionSchema,
  PublicCatalogProductSchema,
  catalogOperations,
  defaultCatalogSettings,
  normalizeCatalogSearch,
} from './public-catalog'
import {
  CatalogBrowseInputSchema,
  CatalogProductDetailSchema,
  CatalogProductSchema,
  CatalogRecordSchema,
  CreateProductInputSchema,
  PRODUCT_COLOR_OPTIONS,
  PRODUCT_COLOR_VALUES,
  PRODUCT_GLAZE_OPTIONS,
  PRODUCT_GLAZE_VALUES,
  ProductColorSchema,
  ProductGlazeSchema,
  ProductSchema,
  ProductThicknessMmSchema,
  QrTokenSchema,
  UpdateProductInputSchema,
  computeProductFullName,
  formatThicknessMm,
  productCardName,
  glazeLabel,
  normalizeProductColor,
} from './catalog'
import { SupplyWarehouseSchema } from './supply-request'

test('normalization and complete stored defaults are restrictive and stable', () => {
  assert.equal(normalizeCatalogSearch('  كاشي‌۱۲٣ SKU-Ab  '), 'کاشی 123 sku-ab')
  assert.equal(
    PublicCatalogBrowseSchema.parse({ search: `${' '.repeat(400)}SKU-Ab` })
      .search,
    'sku-ab',
  )
  const settings = defaultCatalogSettings()
  assert.deepEqual(
    CatalogSettingsSchema.parse({
      ...settings,
      sharing: { ...settings.sharing, allowIndexing: true },
    }),
    settings,
  )
  assert.deepEqual(
    StoredCatalogSettingsSchema.parse({
      ...settings,
      contact: { ...settings.contact, linkToStore: true },
    }),
    settings,
  )
  assert.equal(settings.paused, true)
  assert.equal(settings.base, 'none')
  assert.equal(settings.stock.mode, 'status')
  for (const percentage of [-100, Infinity, NaN])
    assert.equal(
      CatalogSettingsSchema.safeParse({ pricing: { percentage } }).success,
      false,
    )
  assert.equal(
    CatalogSettingsSchema.safeParse({ criteria: { minPrice: 5, maxPrice: 1 } })
      .success,
    false,
  )
  assert.equal(StoredCatalogSettingsSchema.safeParse(settings).success, true)
  assert.equal(StoredCatalogSettingsSchema.safeParse({}).success, false)
  assert.equal(
    StoredCatalogSettingsSchema.safeParse({ ...settings, pricing: {} }).success,
    false,
  )
  assert.equal(
    StoredCatalogSettingsSchema.safeParse({ ...settings, criteria: {} }).success,
    false,
  )

  // Baseline legacy catalog_settings.policy from 20261118_120000_public_catalog.ts (no criteria.glazes)
  const legacyPolicy = {
    paused: true,
    pausedMessage: 'کاتالوگ در حال آماده‌سازی است.',
    base: 'none',
    additions: [],
    exclusions: [],
    criteria: {
      productTypes: [],
      categoryIds: [],
      brandIds: [],
      dimensionIds: [],
      colors: [],
      grades: [],
      tagIds: [],
      tagMatch: 'any',
      stockStatuses: [],
      minPrice: null,
      maxPrice: null,
      onlyWithImage: false,
      onlyWithValidPrice: false,
    },
    pricing: {
      showPrice: true,
      percentage: 0,
      roundingStep: 1,
      note: 'قیمت‌های درج‌شده، قیمت عمومی کاتالوگ هستند.',
    },
    stock: { mode: 'status', displayCap: null },
    presentation: {
      title: 'کاتالوگ پرشین‌پارت',
      introduction: '',
      fallbackImage: null,
      watermark: false,
      view: 'grid',
      sort: 'default',
    },
    sharing: {
      title: 'کاتالوگ پرشین‌پارت',
      description: 'معرفی محصولات پرشین‌پارت',
      image: null,
      allowIndexing: false,
    },
    contact: { channels: [], linkToStore: false },
  }
  const legacyParsed = StoredCatalogSettingsSchema.safeParse(legacyPolicy)
  assert.equal(legacyParsed.success, true)
  if (legacyParsed.success) {
    assert.deepEqual(legacyParsed.data.criteria.glazes, [])
  }
  assert.equal(
    StoredCatalogSettingsSchema.safeParse({ ...legacyPolicy, pricing: {} }).success,
    false,
  )
  assert.equal(
    StoredCatalogSettingsSchema.safeParse({ ...legacyPolicy, criteria: {} }).success,
    false,
  )
})

test('public catalog product operation enforces strict familyOptions', () => {
  const config = {
    title: 'تست',
    introduction: '',
    pausedMessage: '',
    priceNote: '',
    showPrice: true,
    stockMode: 'status' as const,
    watermark: false,
    sort: 'default' as const,
    shareTitle: '',
    shareDescription: '',
    shareImage: null,
    fallbackImage: null,
    contact: [],
  }
  const product = {
    id: '1',
    name: 'محصول ۱',
    sku: 'SKU-1',
    productType: 'tile' as const,
    category: null,
    brand: null,
    dimension: null,
    color: 'سفید',
    grade: 'grade_1' as const,
    tags: [],
    width: 60,
    height: 120,
    unit: 'm2',
    sqmPerCarton: 1.44,
    piecesPerCarton: 2,
    weight: 25,
    secondaryUnit: null,
    itemsPerPack: null,
    approxCoverage: null,
    description: '',
    cover: null,
    photos: [],
    price: { mode: 'amount' as const, amount: 100000 },
    stock: { mode: 'status' as const, status: 'available' as const },
    updatedAt: '2026-01-01',
  }
  const option = {
    id: '2',
    name: 'محصول ۲',
    sku: 'SKU-2',
    productType: 'tile' as const,
    brand: null,
    dimension: null,
    color: 'طوسی',
    grade: 'grade_2' as const,
    tags: [],
    width: 60,
    height: 120,
    unit: 'm2',
    weight: 25,
    itemsPerPack: null,
    price: { mode: 'amount' as const, amount: 120000 },
    stock: { mode: 'status' as const, status: 'available' as const },
  }

  // 1. Valid with empty familyOptions succeeds
  assert.doesNotThrow(() => {
    catalogOperations.product.output.parse({ config, product, familyOptions: [] })
  })

  // 2. Valid with an option succeeds
  assert.doesNotThrow(() => {
    catalogOperations.product.output.parse({
      config,
      product,
      familyOptions: [option],
    })
  })

  // 2b. An option may carry its card image; older CMS responses omit it (case 2)
  const cover = { url: 'https://cdn.example/a.webp', width: 10, height: 10, alt: '' }
  assert.deepEqual(PublicCatalogFamilyOptionSchema.parse({ ...option, cover }).cover, cover)
  assert.equal(PublicCatalogFamilyOptionSchema.parse({ ...option, cover: null }).cover, null)

  // 3. Omitting familyOptions fails
  assert.throws(() => {
    catalogOperations.product.output.parse({ config, product })
  })

  // 4. An option with an extra key fails
  assert.throws(() => {
    catalogOperations.product.output.parse({
      config,
      product,
      familyOptions: [{ ...option, familyId: 10 }],
    })
  })

  // 5. PublicCatalogFamilyOptionSchema directly rejects extra key
  assert.equal(
    PublicCatalogFamilyOptionSchema.safeParse({ ...option, familyId: 10 }).success,
    false,
  )
})

test('qr operation accepts a token and returns a product id', () => {
  assert.equal(catalogOperations.qr.input.safeParse({ token: 'abcd2345' }).success, true)
  assert.equal(catalogOperations.qr.input.safeParse({ token: 'abc', extra: 1 }).success, false)
  assert.equal(catalogOperations.qr.output.safeParse({ productId: 7 }).success, true)
  assert.equal(catalogOperations.qr.output.safeParse({ productId: 0 }).success, false)
})

test('QrTokenSchema trims, uppercases and rejects ambiguous symbols', () => {
  assert.equal(QrTokenSchema.parse(' abcd2345 '), 'ABCD2345')
  assert.equal(QrTokenSchema.safeParse('ABCD2340').success, false) // contains 0
  assert.equal(QrTokenSchema.safeParse('ABCDEFGHI').success, false) // 9 chars
  assert.equal(QrTokenSchema.safeParse('A'.repeat(65)).success, false) // > 64 chars
})

test('PRODUCT_GLAZE_OPTIONS and glazeLabel cover all 14 standard glazes', () => {
  assert.equal(PRODUCT_GLAZE_OPTIONS.length, 14)
  assert.equal(PRODUCT_GLAZE_VALUES.length, 14)
  assert.deepEqual(
    PRODUCT_GLAZE_OPTIONS.map((option) => option.value),
    [...PRODUCT_GLAZE_VALUES],
  )
  for (const option of PRODUCT_GLAZE_OPTIONS) {
    assert.equal(ProductGlazeSchema.safeParse(option.value).success, true)
    assert.equal(glazeLabel(option.value), option.label)
  }
  assert.equal(glazeLabel('matte_punch_porcelain'), 'مات پانچ پرسلان')
  assert.equal(glazeLabel(' matte '), 'مات')
  assert.equal(glazeLabel('unknown'), '')
  assert.equal(glazeLabel(null), '')
  assert.equal(glazeLabel(undefined), '')
  assert.equal(ProductGlazeSchema.safeParse('unknown').success, false)
})

test('PRODUCT_COLOR_OPTIONS has 41 colors and normalizeProductColor normalizes Arabic/ZWNJ variants', () => {
  assert.equal(PRODUCT_COLOR_OPTIONS.length, 41)
  assert.equal(PRODUCT_COLOR_VALUES.length, 41)
  assert.equal(new Set(PRODUCT_COLOR_VALUES).size, 41)
  for (const color of PRODUCT_COLOR_VALUES) {
    assert.equal(ProductColorSchema.safeParse(color).success, true)
  }
  assert.equal(normalizeProductColor('قهوه‌ای تیره'), 'قهوه ای تیره')
  assert.equal(ProductColorSchema.safeParse('قهوه ای تیره').success, true)
  assert.equal(ProductColorSchema.safeParse('قهوه‌ای تیره').success, false)
  assert.equal(normalizeProductColor('  كرم\u200cروشن  '), 'کرم روشن')
  assert.equal(normalizeProductColor('   '), null)
  assert.equal(normalizeProductColor(null), null)
  assert.equal(normalizeProductColor(undefined), null)
})

test('computeProductFullName formats tile (full and partial) and other products deterministically', () => {
  assert.equal(
    computeProductFullName({
      productType: 'tile',
      name: 'کلکته',
      color: 'سفید',
      glaze: 'polish',
      dimensionName: '60×120',
    }),
    'کلکته سفید پولیش 60×120',
  )
  assert.equal(
    computeProductFullName({
      name: '  آلاوس   کلاسیک  ',
      color: 'قهوه‌ای تیره',
      glaze: null,
      dimensionName: '  80×80 ',
    }),
    'آلاوس کلاسیک قهوه ای تیره 80×80',
  )
  assert.equal(
    computeProductFullName({
      productType: 'tile',
      name: 'ساده',
      color: '',
      glaze: 'matte_punch',
      dimensionName: null,
    }),
    'ساده مات پانچ',
  )
  assert.equal(
    computeProductFullName({
      productType: 'other',
      name: '  چسب پودری پرسلان  ',
      color: 'سفید',
      glaze: 'matte',
      dimensionName: '60×120',
    }),
    'چسب پودری پرسلان',
  )
})

test('computeProductFullName appends thickness last and productCardName strips only it', () => {
  const fullName = computeProductFullName({
    productType: 'tile',
    name: 'بنتون',
    color: 'کرم روشن',
    glaze: 'matte',
    dimensionName: '۶۰×۶۰',
    thicknessMm: 15,
  })
  assert.equal(fullName, 'بنتون کرم روشن مات ۶۰×۶۰ ۱۵ میلی‌متر')
  assert.equal(productCardName(fullName, 15), 'بنتون کرم روشن مات ۶۰×۶۰')
  assert.equal(productCardName('بنتون کرم روشن مات ۶۰×۶۰', null), 'بنتون کرم روشن مات ۶۰×۶۰')
  assert.equal(productCardName('بنتون کرم روشن مات ۶۰×۶۰', 15), 'بنتون کرم روشن مات ۶۰×۶۰')
  assert.equal(formatThicknessMm(8.5), '۸٫۵ میلی‌متر')
  assert.equal(formatThicknessMm(null), '')
  assert.equal(formatThicknessMm(0), '')
  assert.equal(
    computeProductFullName({ productType: 'other', name: 'چسب', thicknessMm: 15 }),
    'چسب',
  )
})

test('thicknessMm validates >0 and <=200 across product and catalog schemas', () => {
  for (const valid of [0.1, 8.5, 14, 200]) {
    assert.equal(ProductThicknessMmSchema.safeParse(valid).success, true)
  }
  for (const invalid of [0, -1, 200.01, 250, NaN, Infinity]) {
    assert.equal(ProductThicknessMmSchema.safeParse(invalid).success, false)
  }

  const baseCreate = {
    sku: 'SKU-T1',
    name: 'تست',
    slug: 'test-tile',
  }
  assert.equal(
    CreateProductInputSchema.safeParse({
      ...baseCreate,
      baseName: 'تست',
      fullName: 'تست سفید مات 60×120',
      glaze: 'matte',
      thicknessMm: 10,
    }).success,
    true,
  )
  assert.equal(
    CreateProductInputSchema.safeParse({
      ...baseCreate,
      productType: 'other',
      glaze: null,
      thicknessMm: null,
    }).success,
    true,
  )
  assert.equal(
    CreateProductInputSchema.safeParse({ ...baseCreate, thicknessMm: 0 }).success,
    false,
  )
  assert.equal(
    CreateProductInputSchema.safeParse({ ...baseCreate, thicknessMm: 201 }).success,
    false,
  )
  assert.equal(
    UpdateProductInputSchema.safeParse({ id: '1', glaze: 'invalid_glaze' }).success,
    false,
  )
  assert.equal(
    UpdateProductInputSchema.safeParse({ id: '1', thicknessMm: 12.5, glaze: 'silky' }).success,
    true,
  )
  assert.equal(
    ProductSchema.safeParse({
      id: '1',
      sku: 'SKU-1',
      name: 'تست',
      slug: 'test',
      thicknessMm: 201,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    }).success,
    false,
  )
  assert.equal(
    CatalogProductSchema.safeParse({
      id: '1',
      sku: 'SKU-1',
      name: 'تست',
      slug: 'test',
      tags: [],
      gallery: [],
      finalCustomerPricePerSqm: 1000,
      availability: 'available',
      thicknessMm: -2,
    }).success,
    false,
  )
  assert.equal(
    PublicCatalogProductSchema.safeParse({
      id: '1',
      name: 'محصول',
      sku: 'SKU-1',
      productType: 'tile',
      category: null,
      brand: null,
      dimension: null,
      color: null,
      glaze: 'matte',
      grade: null,
      tags: [],
      width: 60,
      height: 120,
      thicknessMm: 205,
      unit: 'm2',
      sqmPerCarton: 1.44,
      piecesPerCarton: 2,
      weight: null,
      secondaryUnit: null,
      itemsPerPack: null,
      approxCoverage: null,
      description: '',
      photos: [],
      price: { mode: 'unpriced' },
      stock: { mode: 'hidden' },
      updatedAt: '2026-01-01',
    }).success,
    false,
  )
})

test('supplyWarehouses and backward-compatible CatalogRecordSchema validate cleanly', () => {
  assert.equal(
    SupplyWarehouseSchema.safeParse({ id: 3, code: 'FACTORY', name: 'انبار کارخانه' }).success,
    true,
  )
  assert.equal(
    SupplyWarehouseSchema.safeParse({ id: 0, code: 'FACTORY', name: 'انبار کارخانه' }).success,
    false,
  )
  assert.equal(
    SupplyWarehouseSchema.safeParse({ id: 1.5, code: 'FACTORY', name: 'انبار کارخانه' }).success,
    false,
  )

  const legacyDetail = {
    id: 1,
    sku: 'SKU-1',
    name: 'کالا',
    slug: 'kala',
    inventorySqm: 10,
    stockCartons: 5,
    availability: 'available' as const,
    finalCustomerPricePerSqm: 100000,
  }
  assert.equal(CatalogProductDetailSchema.safeParse(legacyDetail).success, true)

  const enrichedRecord = {
    ...legacyDetail,
    createdAt: '2026-01-01T00:00:00Z',
    baseName: 'کالا',
    fullName: 'کالا سفید مات 60×120',
    glaze: 'matte',
    thicknessMm: 10,
    hasSupplySource: true,
    supplyWarehouses: [{ id: 2, code: 'WH-2', name: 'انبار تهران' }],
  }
  const parsed = CatalogRecordSchema.parse(enrichedRecord)
  assert.equal(parsed.glaze, 'matte')
  assert.equal(parsed.thicknessMm, 10)
  assert.deepEqual(parsed.supplyWarehouses, [{ id: 2, code: 'WH-2', name: 'انبار تهران' }])

  assert.equal(
    CatalogProductDetailSchema.safeParse({
      ...legacyDetail,
      supplyWarehouses: [{ id: -1, code: 'BAD', name: 'نامعتبر' }],
    }).success,
    false,
  )
})

test('glazes filter and facet schemas parse defaults and reject invalid values', () => {
  const defaultBrowse = CatalogBrowseInputSchema.parse({})
  assert.deepEqual(defaultBrowse.glazes, [])
  assert.deepEqual(
    CatalogBrowseInputSchema.parse({ glazes: ['matte', 'polish'] }).glazes,
    ['matte', 'polish'],
  )

  const defaultPublicBrowse = PublicCatalogBrowseSchema.parse({})
  assert.deepEqual(defaultPublicBrowse.glazes, [])
  assert.deepEqual(
    PublicCatalogBrowseSchema.parse({ glazes: ['matte', '  polish  '] }).glazes,
    ['matte', 'polish'],
  )
  assert.equal(PublicCatalogBrowseSchema.safeParse({ glazes: [''] }).success, false)

  const criteria = CatalogCriteriaSchema.parse({})
  assert.deepEqual(criteria.glazes, [])
  assert.deepEqual(
    CatalogCriteriaSchema.parse({ glazes: ['glossy'] }).glazes,
    ['glossy'],
  )

  const defaultFacets = PublicCatalogFacetsSchema.parse({
    categories: [],
    brands: [],
    dimensions: [],
    tags: [],
    colors: [],
    grades: [],
  })
  assert.deepEqual(defaultFacets.glazes, [])
  assert.deepEqual(
    PublicCatalogFacetsSchema.parse({
      ...defaultFacets,
      glazes: ['matte', 'polish'],
    }).glazes,
    ['matte', 'polish'],
  )
})
