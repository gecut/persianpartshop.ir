import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import { PRODUCT_GLAZE_VALUES, computeProductFullName } from '@persianpart/contract'

/** Glaze enum before this migration: «ترانس» was its own value and پولیش had no punch variant. */
const LEGACY_GLAZE_VALUES = [
  'matte',
  'matte_punch',
  'matte_porcelain',
  'matte_punch_porcelain',
  'polish',
  'semi_polish',
  'super_polish',
  'nano_polish',
  'trans',
  'silky',
  'leather',
  'glossy',
] as const

function toSqlEnumList(values: readonly string[]): string {
  return values.map((value) => `'${value.replace(/'/g, "''")}'`).join(', ')
}

/** Postgres cannot drop enum values, so the type is rebuilt and the column re-cast onto it. */
export async function rebuildGlazeEnum(db: MigrateUpArgs['db'], values: readonly string[]): Promise<void> {
  await db.execute(sql.raw(`
    ALTER TYPE "public"."enum_products_glaze" RENAME TO "enum_products_glaze_old";
    CREATE TYPE "public"."enum_products_glaze" AS ENUM(${toSqlEnumList(values)});
    ALTER TABLE "products"
      ALTER COLUMN "glaze" TYPE "public"."enum_products_glaze"
        USING "glaze"::text::"public"."enum_products_glaze";
    DROP TYPE "public"."enum_products_glaze_old";
  `))
}

type ProductNameRow = {
  id: number
  name: string
  product_type: string | null
  color: string | null
  glaze: string | null
  thickness_mm: string | number | null
  dimension_name: string | null
  full_name: string | null
}

/** Full names embed the glaze label, so every product whose glaze moved needs a fresh name. */
export async function recomputeFullNames(db: MigrateUpArgs['db'], ids: readonly number[]): Promise<void> {
  if (ids.length === 0) return
  const { rows } = await db.execute<ProductNameRow>(sql`
    SELECT p.id, p.name, p.product_type, p.color, p.glaze, p.thickness_mm, p.full_name, d.name AS dimension_name
    FROM "products" p
    LEFT JOIN "dimensions" d ON d.id = p.dimension_id
    WHERE p.id IN ${sql.raw(`(${ids.map(Number).join(', ')})`)}
    ORDER BY p.id
  `)
  for (const row of rows) {
    const fullName = computeProductFullName({
      productType: row.product_type === 'other' ? 'other' : 'tile',
      name: row.name,
      color: row.color,
      glaze: row.glaze,
      dimensionName: row.dimension_name,
      thicknessMm: row.thickness_mm == null ? null : Number(row.thickness_mm),
    })
    if (fullName === row.full_name) continue
    await db.execute(sql`UPDATE "products" SET "full_name" = ${fullName} WHERE "id" = ${row.id}`)
  }
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE`)
  await db.execute(sql`
    CREATE TABLE "public"."product_glaze_trans_20261210_rollback" (
      "product_id" integer PRIMARY KEY REFERENCES "products" ("id") ON DELETE CASCADE
    );
  `)
  // «ترانس» and پولیش are the same finish; punch is a separate trait, so trans folds into polish.
  const { rows } = await db.execute<{ id: number }>(sql`
    INSERT INTO "public"."product_glaze_trans_20261210_rollback" ("product_id")
    SELECT "id" FROM "products" WHERE "glaze"::text = 'trans'
    RETURNING "product_id" AS id
  `)
  await db.execute(sql`UPDATE "products" SET "glaze" = 'polish' WHERE "glaze"::text = 'trans'`)
  await rebuildGlazeEnum(db, PRODUCT_GLAZE_VALUES)
  await recomputeFullNames(db, rows.map((row) => row.id))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE`)
  // The legacy enum has no punch variant for polish; the nearest legacy value keeps the row valid.
  const { rows: punched } = await db.execute<{ id: number }>(sql`
    UPDATE "products" SET "glaze" = 'polish' WHERE "glaze"::text = 'polish_punch' RETURNING "id"
  `)
  await rebuildGlazeEnum(db, LEGACY_GLAZE_VALUES)
  const { rows: restored } = await db.execute<{ id: number }>(sql`
    UPDATE "products" p SET "glaze" = 'trans'
    FROM "public"."product_glaze_trans_20261210_rollback" saved
    WHERE p."id" = saved."product_id" AND p."glaze"::text = 'polish'
    RETURNING p."id"
  `)
  await db.execute(sql`DROP TABLE "public"."product_glaze_trans_20261210_rollback"`)
  await recomputeFullNames(db, [...punched, ...restored].map((row) => row.id))
}
