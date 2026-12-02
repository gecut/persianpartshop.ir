import { getSalesFactor } from '@persianpart/cms/inventory'
import type { Product } from '@persianpart/cms/types'
import { SupplyWarehouseSchema } from '@persianpart/contract'
import type { z } from 'zod'
import { sdk } from '../lib/payload'

type SupplyWarehouse = z.infer<typeof SupplyWarehouseSchema>

// Catalog hints use the largest single active warehouse balance, never a sum.
export async function attachWarehouseStock(products: Product[]) {
  const maximum = new Map<number, number>()
  const supplied = new Set<number>()
  const supplyWarehousesByProduct = new Map<number, Map<number, SupplyWarehouse>>()

  if (products.length) {
    const productIds = products.map((product) => product.id)
    let page = 1
    while (true) {
      const result = await sdk.find({
        collection: 'warehouse-stock',
        select: { product: true, warehouse: true, inventorySqm: true },
        where: {
          and: [
            { product: { in: productIds } },
            { isActive: { equals: true } },
            { 'warehouse.isActive': { equals: true } },
            { 'warehouse.stockMode': { equals: 'exact' } },
          ],
        },
        depth: 0,
        page,
        limit: 1000,
      })
      for (const balance of result.docs) {
        const id = typeof balance.product === 'object' ? balance.product.id : balance.product
        maximum.set(id, Math.max(maximum.get(id) ?? 0, Number(balance.inventorySqm) || 0))
      }
      if (!result.hasNextPage) break
      page++
    }

    page = 1
    while (true) {
      const result = await sdk.find({
        collection: 'warehouse-stock',
        select: { product: true, warehouse: true },
        where: {
          and: [
            { product: { in: productIds } },
            { isActive: { equals: true } },
            { 'warehouse.isActive': { equals: true } },
            { 'warehouse.stockMode': { equals: 'inquiry' } },
          ],
        },
        sort: 'id',
        depth: 1,
        page,
        limit: 1000,
      })
      for (const source of result.docs) {
        const productId = typeof source.product === 'object' ? source.product.id : source.product
        supplied.add(productId)
        if (typeof source.warehouse === 'object' && source.warehouse !== null) {
          const warehouseId = Number(source.warehouse.id)
          if (Number.isSafeInteger(warehouseId) && warehouseId > 0) {
            let warehouses = supplyWarehousesByProduct.get(productId)
            if (!warehouses) {
              warehouses = new Map<number, SupplyWarehouse>()
              supplyWarehousesByProduct.set(productId, warehouses)
            }
            if (!warehouses.has(warehouseId)) {
              warehouses.set(warehouseId, {
                id: warehouseId,
                code: typeof source.warehouse.code === 'string' ? source.warehouse.code : '',
                name: typeof source.warehouse.name === 'string' ? source.warehouse.name : '',
              })
            }
          }
        }
      }
      if (!result.hasNextPage) break
      page++
    }
  }

  return products.map((product) => {
    const inventorySqm = maximum.get(product.id) ?? 0
    const stockCartons =
      product.productType === 'other'
        ? inventorySqm
        : Math.floor(Math.round(inventorySqm * 100) / Math.round(getSalesFactor(product) * 100))
    const matchesInStockFilter =
      inventorySqm > 0 &&
      (product.productType === 'other' ||
        (product.sqmPerCarton != null && inventorySqm >= Math.round(product.sqmPerCarton * 100) / 100))
    const warehouseMap = supplyWarehousesByProduct.get(product.id)
    const supplyWarehouses = warehouseMap
      ? [...warehouseMap.values()].sort((a, b) => a.id - b.id)
      : []

    return {
      ...product,
      matchesInStockFilter,
      hasSupplySource: supplyWarehouses.length > 0 || supplied.has(product.id),
      supplyWarehouses,
      cartonsPerPallet: product.productType === 'other' ? null : product.cartonsPerPallet ?? null,
      inventorySqm,
      stockCartons,
      availability: stockCartons > 0 ? 'available' : 'out_of_stock',
    }
  })
}
