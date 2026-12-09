import type { CollectionAfterChangeHook } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import { getTransactionDb } from '../../lib/transaction'
import { computeProductFullNameFromDoc, normalizeProductType } from '../products/_computed-name'

export const syncProductDimensions: CollectionAfterChangeHook = async ({ doc, req, previousDoc, operation }) => {
  if (operation !== 'update') return doc

  const nameChanged = (doc.name ?? null) !== (previousDoc?.name ?? null)
  const widthChanged = doc.width !== previousDoc?.width
  const heightChanged = doc.height !== previousDoc?.height
  if (!nameChanged && !widthChanged && !heightChanged) return doc

  const db = await getTransactionDb(req)
  // Same dimension -> product lock order as product writes; no recursive product hooks.
  const connected = await db.execute(sql`
    SELECT id, name, product_type, color, glaze, thickness_mm
    FROM products
    WHERE dimension_id = ${doc.id}
    ORDER BY id ASC
    FOR UPDATE
  `)

  const dimensionName = typeof doc.name === 'string' ? doc.name : null
  for (const row of connected.rows) {
    if (normalizeProductType(row.product_type) === 'other') continue

    const fullName = computeProductFullNameFromDoc(
      {
        productType: row.product_type,
        name: row.name,
        color: row.color,
        glaze: row.glaze,
        thicknessMm: row.thickness_mm,
      },
      dimensionName,
    )

    await db.execute(sql`
      UPDATE products
      SET width = ${doc.width}, height = ${doc.height}, full_name = ${fullName}, updated_at = NOW()
      WHERE id = ${row.id}
    `)
  }

  return doc
}
