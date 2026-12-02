import { sql } from '@payloadcms/db-postgres'
import type { CollectionBeforeChangeHook, PayloadRequest } from 'payload'
import { getReadDb } from '../../lib/transaction'
import { fieldError, relationId } from '../../lib/validation'
import {
  computeProductFullNameFromDoc,
  getCachedDimensionName,
  mergeProductFields,
  normalizeColorField,
  normalizeGlazeField,
  normalizeProductType,
  setCachedDimensionName,
} from './_computed-name'

async function resolveDimensionName(
  req: PayloadRequest,
  dimensionValue: unknown,
): Promise<string | null> {
  const rawId = relationId(dimensionValue)
  if (rawId == null) return null

  const id = Number(rawId)
  if (!Number.isSafeInteger(id) || id <= 0) {
    fieldError('dimension', 'ابعاد انتخاب‌شده معتبر نیست.')
  }

  const cached = getCachedDimensionName(req, id)
  if (cached !== undefined) return cached

  let dimensionName: string | null = null

  if (req?.payload?.db?.name === 'postgres') {
    const db = await getReadDb(req)
    const hasTx = (await req.transactionID) != null
    const result = await db.execute(
      hasTx
        ? sql`SELECT name FROM dimensions WHERE id = ${id} FOR SHARE`
        : sql`SELECT name FROM dimensions WHERE id = ${id}`,
    )
    const row = result.rows[0]
    if (!row) {
      fieldError('dimension', 'ابعاد انتخاب‌شده یافت نشد.')
    }
    dimensionName = row.name == null ? null : String(row.name)
  } else if (req?.payload?.findByID) {
    const dim = await req.payload.findByID({
      collection: 'dimensions',
      id,
      depth: 0,
      disableErrors: true,
      req,
    })
    if (!dim) {
      fieldError('dimension', 'ابعاد انتخاب‌شده یافت نشد.')
    }
    dimensionName = typeof dim.name === 'string' ? dim.name : null
  } else if (
    dimensionValue &&
    typeof dimensionValue === 'object' &&
    'name' in dimensionValue &&
    typeof dimensionValue.name === 'string'
  ) {
    dimensionName = dimensionValue.name
  } else {
    fieldError('dimension', 'دسترسی به پایگاه داده برای بررسی ابعاد امکان‌پذیر نیست.')
  }

  setCachedDimensionName(req, id, dimensionName)
  return dimensionName
}

export const computeFullNameBeforeChange: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  req,
}) => {
  if (!data) return data

  const effective = mergeProductFields(originalDoc, data)
  const productType = normalizeProductType(effective.productType)

  if (productType === 'other') {
    data.color = null
    data.glaze = null
    data.thicknessMm = null
    data.dimension = null
    data.width = null
    data.height = null
    data.fullName = computeProductFullNameFromDoc(
      { ...effective, productType: 'other', color: null, glaze: null, dimension: null },
      null,
    )
    return data
  }

  if (data.color !== undefined) {
    data.color = normalizeColorField(data.color)
    effective.color = data.color
  }
  if (data.glaze !== undefined) {
    data.glaze = normalizeGlazeField(data.glaze)
    effective.glaze = data.glaze
  }

  const dimensionName = await resolveDimensionName(req, effective.dimension)
  data.fullName = computeProductFullNameFromDoc(effective, dimensionName)
  return data
}
