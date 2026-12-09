import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'
import { computeProductFullName } from '@persianpart/contract'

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

/** Recompute stored full names; `withThickness` false restores the pre-thickness formula. */
async function recomputeFullNames(db: MigrateUpArgs['db'], withThickness: boolean): Promise<void> {
  const { rows } = await db.execute<ProductNameRow>(sql`
    SELECT p.id, p.name, p.product_type, p.color, p.glaze, p.thickness_mm, p.full_name, d.name AS dimension_name
    FROM "products" p
    LEFT JOIN "dimensions" d ON d.id = p.dimension_id
    WHERE p.thickness_mm IS NOT NULL
    ORDER BY p.id
    FOR UPDATE OF p
  `)
  for (const row of rows) {
    const thickness = row.thickness_mm == null ? null : Number(row.thickness_mm)
    const fullName = computeProductFullName({
      productType: row.product_type === 'other' ? 'other' : 'tile',
      name: row.name,
      color: row.color,
      glaze: row.glaze,
      dimensionName: row.dimension_name,
      thicknessMm: withThickness ? thickness : null,
    })
    if (fullName === row.full_name) continue
    await db.execute(sql`UPDATE "products" SET "full_name" = ${fullName} WHERE "id" = ${row.id}`)
  }
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await recomputeFullNames(db, true)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await recomputeFullNames(db, false)
}
