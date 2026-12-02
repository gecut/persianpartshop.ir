import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readdir } from 'node:fs/promises'
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'
import { PRODUCT_COLOR_VALUES, PRODUCT_GLAZE_VALUES } from '@persianpart/contract'
import { migrations } from '../migrations/index'
import { down, up } from '../migrations/20261130_120000_tile_specs_and_computed_name'

interface CapturedQuery {
  text: string
  params: unknown[]
}

function flattenSqlQuery(query: unknown): CapturedQuery {
  if (!query || typeof query !== 'object' || !('queryChunks' in query)) {
    return { text: String(query), params: [] }
  }
  const chunks = (query as { queryChunks: unknown[] }).queryChunks
  let text = ''
  const params: unknown[] = []
  for (const chunk of chunks) {
    if (
      chunk &&
      typeof chunk === 'object' &&
      'value' in chunk &&
      Array.isArray((chunk as { value: unknown }).value)
    ) {
      text += ((chunk as { value: string[] }).value).join('')
    } else {
      params.push(chunk)
      text += `$${params.length}`
    }
  }
  return { text: text.replace(/\s+/g, ' ').trim(), params }
}

function createMockDb(
  handler: (query: CapturedQuery) => Promise<{ rows: Record<string, unknown>[] }> | { rows: Record<string, unknown>[] },
) {
  const executed: CapturedQuery[] = []
  const db = {
    execute: async (query: unknown) => {
      const flat = flattenSqlQuery(query)
      executed.push(flat)
      return handler(flat)
    },
  }
  return { db, executed }
}

test('migration is registered in migrations/index.ts as the latest migration', () => {
  const entry = migrations.find((m) => m.name === '20261130_120000_tile_specs_and_computed_name')
  assert.ok(entry, 'Expected migration to be registered in migrations/index.ts')
  assert.equal(entry.up, up)
  assert.equal(entry.down, down)
  assert.equal(migrations[migrations.length - 1]?.name, '20261130_120000_tile_specs_and_computed_name')
})

test('Payload filesystem discovery finds only registered migration modules', async () => {
  const files = await readdir(new URL('../migrations/', import.meta.url))
  const names = files.filter((file) => file.endsWith('.ts') || file.endsWith('.js'))
    .filter((file) => file !== 'index.ts' && file !== 'index.js')
    .map((file) => file.split('.')[0])
  assert.deepEqual(names.sort(), migrations.map(({ name }) => name).sort())
})

test('up saves changed originals before conversion and writes normalized product data', async () => {
  const { db, executed } = createMockDb((query) => query.text.startsWith('SELECT p.id') ? {
    rows: [
      { id: 1, name: 'آلپ قهوه‌ای تیره مات (۲۰ میل) 120x60', product_type: 'tile', color: 'قهوه‌ای تیره', dimension_name: '۶۰×۱۲۰' },
      { id: 2, name: '  چسب کاشی  ', product_type: 'other', color: 'رنگ قدیمی' },
      { id: 3, name: 'محصول ساده', product_type: 'tile', color: null },
    ],
  } : { rows: [] })

  await up({ db } as unknown as MigrateUpArgs)

  assert.match(executed[0]!.text, /^LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE$/)
  const enumSql = executed.find((query) => query.text.startsWith('CREATE TYPE'))!.text
  assert.match(enumSql, /CREATE TYPE "public"\."enum_products_color" AS ENUM/)
  assert.match(enumSql, /CREATE TYPE "public"\."enum_products_glaze" AS ENUM/)
  for (const value of [...PRODUCT_COLOR_VALUES, ...PRODUCT_GLAZE_VALUES]) {
    assert.ok(enumSql.includes(`'${value}'`))
  }
  const snapshots = executed.filter((query) => query.text.startsWith('INSERT INTO'))
  assert.deepEqual(snapshots.map((query) => query.params), [
    [1, 'آلپ قهوه‌ای تیره مات (۲۰ میل) 120x60', 'قهوه‌ای تیره', 'آلپ', 'قهوه ای تیره'],
    [2, '  چسب کاشی  ', 'رنگ قدیمی', 'چسب کاشی', null],
  ])
  const castIndex = executed.findIndex((query) => query.text.includes('ALTER COLUMN "color" TYPE'))
  assert.ok(castIndex > executed.indexOf(snapshots[1]!))
  const backfill = executed.filter((query) => query.text.startsWith('UPDATE "products" SET "name"'))
  assert.deepEqual(backfill.map((query) => query.params), [
    ['آلپ', 'matte', 20, 'آلپ قهوه ای تیره مات ۶۰×۱۲۰', 1],
    ['چسب کاشی', null, null, 'چسب کاشی', 2],
    ['محصول ساده', null, null, 'محصول ساده', 3],
  ])
  assert.match(executed.at(-1)!.text, /SET NOT NULL.*CREATE INDEX "products_full_name_idx"/)
})

test('up aborts before changing data or schema when legacy tile colors are invalid', async () => {
  const { db, executed } = createMockDb((query) => query.text.startsWith('SELECT p.id') ? {
    rows: [
      { id: 10, name: 'سرامیک', product_type: 'tile', color: 'بنفش عجیب' },
      { id: 11, name: 'چسب کاشی', product_type: 'other', color: 'رنگ قدیمی' },
      { id: 12, name: 'کاشی', product_type: null, color: 'یشمی' },
    ],
  } : { rows: [] })

  await assert.rejects(() => up({ db } as unknown as MigrateUpArgs), (error: unknown) => {
    assert.ok(error instanceof Error)
    assert.match(error.message, /#10: "بنفش عجیب"/)
    assert.match(error.message, /#12: "یشمی"/)
    assert.doesNotMatch(error.message, /#11/)
    return true
  })
  assert.ok(executed.every(({ text }) => /^(LOCK TABLE|SELECT)/.test(text)))
})

test('up handles an empty products table and skips already applied conversions', async () => {
  const empty = createMockDb(() => ({ rows: [] }))
  await up({ db: empty.db } as unknown as MigrateUpArgs)
  assert.ok(empty.executed.some(({ text }) => text.includes('SET NOT NULL')))

  const applied = createMockDb((query) => ({ rows: query.text.includes('to_regclass') ? [{ applied: true }] : [] }))
  await up({ db: applied.db } as unknown as MigrateUpArgs)
  assert.equal(applied.executed.length, 2)
})

test('down restores original names and colors with independent guards for subsequent edits', async () => {
  const { db, executed } = createMockDb(() => ({ rows: [] }))
  await down({ db } as unknown as MigrateDownArgs)

  const { text } = executed[0]!
  assert.match(text, /ALTER COLUMN "color" TYPE varchar.*UPDATE "products"/)
  assert.match(text, /CASE WHEN p\."name" = saved\."migrated_name" THEN saved\."original_name"/)
  assert.match(text, /CASE WHEN p\."color" IS NOT DISTINCT FROM saved\."migrated_color" THEN saved\."original_color"/)
  assert.match(text, /DROP COLUMN "full_name".*DROP TABLE .*rollback.*DROP TYPE/)
})
