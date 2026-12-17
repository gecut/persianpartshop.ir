import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CompiledCatalogPolicy } from './catalog-query-types'
import { catalogQuerySQL } from './catalog-query-sql'
import { gradeRankSql } from './grade-order-sql'

test('catalogQuerySQL parameters familyId and wraps policy condition', () => {
  const policy: CompiledCatalogPolicy = {
    clauses: [],
    pricing: {
      showPrice: true,
      percentage: 10,
      roundingStep: 1000,
      note: '',
    },
    condition: {
      op: 'or',
      items: [
        { op: 'active' },
        { op: 'constant', value: false },
      ],
    },
  }

  const result = catalogQuerySQL({
    policy,
    mode: 'browse',
    familyId: 9,
    limit: 100,
  })

  // 1. params contains 9
  assert.ok(result.params.includes(9), 'params should contain familyId 9')

  // 2. matching WHERE wraps condition: text contains "WHERE ("
  assert.ok(
    result.text.includes('WHERE ('),
    'matching clause must wrap condition in parentheses',
  )

  // 3. text includes parameter for family_id, e.g. "p.family_id = $n::bigint"
  assert.ok(
    /p\.family_id\s*=\s*\$\d+::bigint/.test(result.text),
    'family_id condition must be parameterized with ::bigint',
  )

  // 4. text never contains literal 9 outside of parameter placeholder
  const paramIndex = result.params.indexOf(9) + 1
  const sanitizedText = result.text.replaceAll(`$${paramIndex}`, '')
  assert.ok(
    !sanitizedText.includes('9'),
    'SQL text must not contain literal 9 outside parameter placeholder',
  )

  // 5. Without familyId, p.family_id is not in SQL text
  const resultWithoutFamily = catalogQuerySQL({
    policy,
    mode: 'browse',
    limit: 100,
  })
  assert.ok(!resultWithoutFamily.params.includes(9))
  assert.ok(!resultWithoutFamily.text.includes('p.family_id'))
  assert.ok(resultWithoutFamily.text.includes('WHERE ('))
})

test('catalogQuerySQL supports glaze filter, glazes facet, fullName search/sort, and glaze/thicknessMm projection', () => {
  const policy: CompiledCatalogPolicy = {
    clauses: [
      { reasonCode: 'VISITOR_GLAZE', condition: { op: 'in', field: 'glaze', values: ['matte', 'polish'] } },
      { reasonCode: 'VISITOR_SEARCH', condition: { op: 'search', value: 'کلکته' } },
    ],
    pricing: {
      showPrice: true,
      percentage: 0,
      roundingStep: 1,
      note: '',
    },
    condition: {
      op: 'and',
      items: [
        { op: 'active' },
        { op: 'ref', code: 'VISITOR_GLAZE' },
        { op: 'ref', code: 'VISITOR_SEARCH' },
      ],
    },
  }

  const browseSql = catalogQuerySQL({ policy, mode: 'browse', sort: 'default' })
  assert.ok(/p\.glaze::text\s*=\s*ANY\(\$\d+::text\[\]\)/.test(browseSql.text))
  assert.ok(browseSql.params.some((param) => Array.isArray(param) && param.includes('matte') && param.includes('polish')))
  assert.ok(!browseSql.text.includes("'matte'"))
  assert.ok(browseSql.text.includes("COALESCE(NULLIF(p.full_name, ''), p.name)"))
  assert.ok(browseSql.text.includes(`ORDER BY p.name ASC, ${gradeRankSql('p.grade')} ASC, COALESCE(NULLIF(p.full_name, ''), p.name) ASC, p.id ASC`))
  assert.ok(browseSql.text.includes('p.glaze::text AS glaze'))
  assert.ok(browseSql.text.includes('p.thickness_mm AS thickness_mm'))
  assert.ok(browseSql.text.includes("'glaze',glaze,'thicknessMm',thickness_mm"))
  assert.ok(browseSql.text.includes("'glazes','[]'::json"))

  const facetsSql = catalogQuerySQL({ policy, mode: 'facets' })
  assert.ok(facetsSql.text.includes("'glazes', COALESCE((SELECT json_agg(x.glaze ORDER BY x.glaze) FROM (SELECT DISTINCT glaze::text AS glaze FROM matching WHERE glaze IS NOT NULL AND glaze::text <> '') x),'[]'::json)"))

  const emptyGlazeSql = catalogQuerySQL({
    policy: {
      ...policy,
      clauses: [],
      condition: { op: 'in', field: 'glaze', values: [] },
    },
    mode: 'browse',
  })
  assert.ok(emptyGlazeSql.text.includes('WHERE (FALSE)'))
})

test('catalogQuerySQL casts color to ::text in facet, search, and color-filter clauses', () => {
  const policy: CompiledCatalogPolicy = {
    clauses: [
      { reasonCode: 'VISITOR_COLOR', condition: { op: 'in', field: 'color', values: ['سفید', 'طوسی'] } },
      { reasonCode: 'VISITOR_SEARCH', condition: { op: 'search', value: 'سفید' } },
    ],
    pricing: {
      showPrice: true,
      percentage: 0,
      roundingStep: 1,
      note: '',
    },
    condition: {
      op: 'and',
      items: [
        { op: 'active' },
        { op: 'ref', code: 'VISITOR_COLOR' },
        { op: 'ref', code: 'VISITOR_SEARCH' },
      ],
    },
  }

  const browseSql = catalogQuerySQL({ policy, mode: 'browse' })
  assert.ok(/p\.color::text\s*=\s*ANY\(\$\d+::text\[\]\)/.test(browseSql.text))
  assert.ok(browseSql.params.some((param) => Array.isArray(param) && param.includes('سفید') && param.includes('طوسی')))
  assert.ok(browseSql.text.includes("COALESCE(p.color::text,'')"))
  assert.ok(!browseSql.text.includes("COALESCE(p.color,'')"))

  const facetsSql = catalogQuerySQL({ policy, mode: 'facets' })
  assert.ok(
    facetsSql.text.includes(
      "'colors', COALESCE((SELECT json_agg(x.color ORDER BY x.color) FROM (SELECT DISTINCT color::text AS color FROM matching WHERE color IS NOT NULL AND color::text <> '') x),'[]'::json)",
    ),
  )
  assert.ok(!facetsSql.text.includes("color <> ''"))
  assert.ok(facetsSql.text.includes("COALESCE(p.color::text,'')"))
})

test('catalogQuerySQL stock sorts put available products first and break ties by default order', () => {
  const policy: CompiledCatalogPolicy = {
    clauses: [],
    pricing: { showPrice: true, percentage: 0, roundingStep: 1, note: '' },
    condition: { op: 'active' },
  }
  const byDefault = `p.name ASC, ${gradeRankSql('p.grade')} ASC, COALESCE(NULLIF(p.full_name, ''), p.name) ASC, p.id ASC`
  const most = catalogQuerySQL({ policy, mode: 'browse', sort: 'most_stock' }).text
  assert.ok(most.includes(`ORDER BY (p.catalog_status = 'available') DESC, p.catalog_quantity DESC, ${byDefault}`), most)
  const least = catalogQuerySQL({ policy, mode: 'browse', sort: 'least_stock' }).text
  assert.ok(least.includes(`ORDER BY (p.catalog_status = 'available') DESC, p.catalog_quantity ASC, ${byDefault}`), least)
  const cheapest = catalogQuerySQL({ policy, mode: 'browse', sort: 'cheapest' }).text
  assert.ok(cheapest.includes(`ORDER BY p.catalog_price ASC NULLS LAST, ${byDefault}`), cheapest)
})
