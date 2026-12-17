import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalogBrowseQuery } from './catalog-browse.endpoint'

const baseInput = {
  page: 1,
  limit: 24,
  search: '',
  dimension: null,
  brands: [],
  colors: [],
  glazes: [],
  grades: [],
  tags: [],
  category: null,
  inStock: false,
  supplyMode: false,
  sort: 'default' as const,
  allowedCategoryIds: [],
  markupPercent: 0,
}

test('catalogBrowseQuery casts p.color::text in color filter and search clauses', () => {
  const result = catalogBrowseQuery({
    ...baseInput,
    colors: ['سفید', 'استاندارد'],
    search: 'سفید',
    glazes: ['matte'],
    grades: ['درجه یک'],
  })

  assert.ok(
    /COALESCE\(NULLIF\(p\.color::text,''\),'استاندارد'\)\s*=\s*ANY\(\$\d+::text\[\]\)/.test(result.text),
    'color filter must cast p.color::text before NULLIF/COALESCE',
  )
  assert.ok(
    !result.text.includes("NULLIF(p.color,'')"),
    'color filter must not pass uncast enum p.color into NULLIF',
  )

  assert.ok(
    /lower\(COALESCE\(p\.color::text,'استاندارد'\)\)\s+LIKE\s+\$\d+/.test(result.text),
    'search filter must cast p.color::text before COALESCE with fallback string',
  )
  assert.ok(
    !result.text.includes("COALESCE(p.color,'استاندارد')"),
    'search filter must not pass uncast enum p.color into COALESCE',
  )

  assert.ok(/p\.glaze::text\s*=\s*ANY\(\$\d+::text\[\]\)/.test(result.text))
  assert.ok(/p\.grade::text\s*=\s*ANY\(\$\d+::text\[\]\)/.test(result.text))
  assert.ok(result.params.some((param) => Array.isArray(param) && param.includes('سفید') && param.includes('استاندارد')))
  assert.ok(result.params.includes('%سفید%'))
})

test('catalogBrowseQuery omits color and search predicates when filters are empty', () => {
  const result = catalogBrowseQuery(baseInput)

  assert.ok(!result.text.includes('p.color'))
  assert.ok(!result.text.includes('LIKE'))
})

const orderBy = (text: string) => text.slice(text.lastIndexOf('ORDER BY '), text.lastIndexOf(' LIMIT '))

test('catalogBrowseQuery default order is base name, grade, display name, id', () => {
  assert.equal(
    orderBy(catalogBrowseQuery(baseInput).text),
    'ORDER BY p.name ASC, p.grade_rank ASC, p.display_name ASC, p.id ASC',
  )
})

test('catalogBrowseQuery most_stock orders sellable first then quantity desc', () => {
  const order = orderBy(catalogBrowseQuery({ ...baseInput, sort: 'most_stock' }).text)
  assert.ok(order.startsWith('ORDER BY p.sellable DESC, p.stock DESC, '), order)
  assert.ok(order.endsWith('p.id ASC'), order)
})

test('catalogBrowseQuery least_stock orders quantity asc', () => {
  const order = orderBy(catalogBrowseQuery({ ...baseInput, sort: 'least_stock' }).text)
  assert.ok(order.startsWith('ORDER BY p.sellable DESC, p.stock ASC, '), order)
})

test('catalogBrowseQuery price sorts break ties with the default order', () => {
  assert.equal(
    orderBy(catalogBrowseQuery({ ...baseInput, sort: 'cheapest' }).text),
    'ORDER BY p.price ASC, p.name ASC, p.grade_rank ASC, p.display_name ASC, p.id ASC',
  )
})
