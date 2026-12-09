import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import { PRODUCT_GLAZE_VALUES } from '@persianpart/contract'

import { rebuildGlazeEnum, recomputeFullNames } from './20261210_120000_glaze_polish_punch'

/** Glaze enum after 20261210: ترانس had been folded into پولیش and had no punch variant. */
const POLISH_PUNCH_ERA_GLAZE_VALUES = [
  'matte',
  'matte_punch',
  'matte_porcelain',
  'matte_punch_porcelain',
  'polish',
  'polish_punch',
  'semi_polish',
  'super_polish',
  'nano_polish',
  'silky',
  'leather',
  'glossy',
] as const

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE`)
  // ترانس and پولیش are distinct finishes after all, each with a punch variant.
  await rebuildGlazeEnum(db, PRODUCT_GLAZE_VALUES)
  // Rows 20261210 folded from trans into polish go back, unless someone has since re-classified them.
  const { rows } = await db.execute<{ id: number }>(sql`
    UPDATE "products" p SET "glaze" = 'trans'
    FROM "public"."product_glaze_trans_20261210_rollback" saved
    WHERE p."id" = saved."product_id" AND p."glaze"::text = 'polish'
    RETURNING p."id"
  `)
  await recomputeFullNames(db, rows.map((row) => row.id))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE`)
  const { rows } = await db.execute<{ id: number }>(sql`
    UPDATE "products"
    SET "glaze" = CASE "glaze"::text WHEN 'trans_punch' THEN 'polish_punch' ELSE 'polish' END::text::"public"."enum_products_glaze"
    WHERE "glaze"::text IN ('trans', 'trans_punch')
    RETURNING "id"
  `)
  await rebuildGlazeEnum(db, POLISH_PUNCH_ERA_GLAZE_VALUES)
  await recomputeFullNames(db, rows.map((row) => row.id))
}
