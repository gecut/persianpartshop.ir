# 01 — Persisted domain models

Reviewed: 2026-12-02. CMS collection definitions and generated [Payload types](../../apps/cms/src/payload-types.ts) describe persistence. Contract/UI DTOs can rename or omit fields; they are not additional database entities. PostgreSQL collection IDs are numeric; API boundaries also accept some string IDs.

```mermaid
erDiagram
    CustomerType ||--o{ User : prices
    User ||--o{ Order : places
    User ||--o{ SupplyRequest : requests
    Warehouse ||--o{ Order : supplies
    Warehouse ||--o{ SupplyRequest : fulfills
    Warehouse ||--o{ WarehouseStock : holds
    Product ||--o{ WarehouseStock : balances
    Order ||--|{ OrderItem : snapshots
    Product ||--o{ OrderItem : references
    Product ||--o{ SupplyRequest : inquired_for
    Plan }o--o{ User : assigned_to
    Plan }o--o{ Product : presents
```

## Glossary (Persian term → meaning → where it lives)

| Persian | Meaning | Model / field |
| --- | --- | --- |
| نماینده فروش | Customer: a shop owner/retailer who buys from PersianPart | `users` |
| نوع مشتری | Price tier; `markupPercent` adjusts the shared base price | `customer-types` |
| طرح (محصول) | Product family grouping variants of one design; beta has 30, all under brand «پرسپولیس یزد» | `product-families` |
| طرح (فروش) | Sales-offer announcement; not a family. Informational only | `plans` |
| درجه / grade | Manufacturer-defined quality class; no logic attached | `products.grade` (`grade_1..4`, `grade_d`, `grade_c`, `cg3`) |
| انبار مشهد / کارخانه | `exact` warehouse / `inquiry` warehouse | `warehouses.stockMode` |
| درخواست تأمین | Manual availability request for non-exact stock | `supply-requests` |
| کیمیا | Kimia accounting software whose daily export feeds price/stock import | CSV importer in `warehouse-stock` |

"طرح" is ambiguous: always say *product family* or *sales plan* in code and docs.

## Observed beta facts (2026-11-22, not production)

- `dimensions.name` is display text (e.g. «۶۰×۲۰») while `width`/`height` store the numeric size with width ≤ height (`width 20, height 60`). The slug follows `width x height` (`20x60`). Do not derive size from the name.
- Slab products (category 3, 120×280, `sqmPerCarton 3.36`, `cartonsPerPallet 36`) were observed with `unit: "bag"` while `productType: "tile"`. For tile, the selling factor is `sqmPerCarton`; treat the `unit` value there as inconsistent legacy metadata `[ASSUMPTION]` and verify before relying on it.
- Legacy order 1 was observed with null `productName`/`productSku` on lines (created before item snapshotting); subsequent orders carry them.
- Two brands exist; the three newest products sampled use brand 1; brand 2 usage is unverified.

## Customer and staff

`users`: required `fullName`, unique `phone`, `customerType`, `status` (`active`, `pending`, `suspended`). Optional `companyName`, `nationalCode` (کد ملی), `economicCode` (کد اقتصادی), `province`, `city`, `address`, address array, internal `notes`, `isBanned`, `banReason`, `allowedCategories`, `hideExactStock`, `disableOrdering`, `canUseProductQr`, `showProductImageWatermark`, and document array. Documents hold type, media file, review status (`pending`, `approved`, `rejected`), rejection reason and upload time. Empty allowed categories means unrestricted categories. Hiding exact stock also disables ordering. QR access defaults to false. `nationalCode` and `economicCode` are preserved in customer order DTOs (`CustomerOrderDocumentSchema`) and rendered on A5 proforma invoices when present.

`admins`: Payload-authenticated email/password accounts with API-key support, `name`, optional `phone`, `isActive`, and selectable roles `superadmin`, `manager`, `support`, `service`. Admin/customer phone linking can create a separate customer record; staff identity is not the same collection as a customer.

`customer-types`: `name`, unique `slug`, required numeric `markupPercent`, optional description and active flag. Negative markup is supported. Historical orders store final monetary amounts, not a complete tier/markup snapshot.

## Products and taxonomies

`products`: required unique `sku`, unique `slug`, `name` (`نام پایه / طرح`), and stored non-virtual `fullName` (`نام محاسباتی کالا`, indexed via `products_full_name_idx`, `admin.useAsTitle: 'fullName'`); optional category/brand/tags/media/family, grade/rich description and dimensions. Slug derives from SKU when missing on creation and is preserved on ordinary updates. SKU immutability is not a declared collection invariant.

- `productType`: `tile` or `other`.
- `fullName` computation (SSOT `computeProductFullName` in `packages/contract/src/catalog.ts`): computed deterministically server-side in `beforeChange` (and pre-populated in `beforeValidate`, as well as recalculated in `dimensions` `afterChange` when dimension `name`/`width`/`height` changes). For `tile` (or default), `fullName` joins non-empty `[name, normalizeProductColor(color), glazeLabel(glaze), dimension.name]` with single spaces. For `other`, `fullName` is `name.trim()` and `color`, `glaze`, `thicknessMm`, and `dimension` are cleared to `null`.
- Tile-only technical specs (conditional on `productType === 'tile'`):
  - `color`: normalized `select` field (`enum_products_color`, 41 canonical values in `PRODUCT_COLOR_OPTIONS`; `normalizeProductColor` normalizes Arabic/Persian letters and ZWNJ/whitespace, e.g. `'قهوه‌ای تیره'` → `'قهوه ای تیره'`).
  - `glaze`: `select` field (`enum_products_glaze`, 12 canonical values in `PRODUCT_GLAZE_OPTIONS`).
  - `thicknessMm`: positive number (`0.1`–`200` mm, at most 2 decimal places).
  - `dimension` relationship (`width`/`height` synced from `dimensions`), `grade`, `family` (`product-families`), `cartonsPerPallet`.
- Catalog/API DTOs expose `name` populated with `fullName || name`, while commerce DTOs (`CatalogProductSchema`, `CatalogProductDetailSchema`, `CatalogRecordSchema`) also carry `baseName` (`products.name`), `fullName`, `glaze`, `thicknessMm`, normalized `color`, and `supplyWarehouses` (`{ id, code, name }[]`, sorted ascending by warehouse `id`, alongside `hasSupplySource`). Public catalog DTOs (`PublicCatalogProductSchema`, `PublicCatalogFamilyOptionSchema`) expose `name` (`fullName || name`), `glaze`, `thicknessMm`, and `glazes` filter/facets.
- Tile `sqmPerCarton` is the positive selling factor used for orders; `piecesPerCarton`, dimensions and grade are metadata. Dimension/grade are not universally required by schema; do not describe a separate completeness blocker that is not implemented.
- Other primary `unit`: `bag`, `bucket`, `pack`, `can`, `branch`, `piece`, `box`, `roll`, `kg`, `liter`. Selling factor is 1 even if legacy carton metadata exists.
- `secondary_unit`, `weight`, `itemsPerPack`, `approxCoverage` describe contents; they do not convert ordered quantities to another selling unit.
- `basePricePerSqm` retains its historical field name: Tomans per square meter for tile, per primary selling unit for other.
- Product `inventorySqm`/`stockCartons` columns remain for schema compatibility, are hidden/write-blocked through normal field access, and are not the operational stock source.

`qr-codes`: opaque 8-character uppercase `token` (generated in CMS), optional `product` relationship (many-to-one), optional `store`, optional `note`, and `isActive`. Only managers and superadmins can create or edit `qr-codes`, and deletion is forbidden. Printed labels are 60 × 80 mm PNGs rendered by the CMS pointing to `/Q/<token>`.

`categories`, `brands`, `tags`, `dimensions`, `media` hold catalog metadata. See their [collection definitions](../../apps/cms/src/collections) for individual constraints rather than treating illustrative trade attributes as implemented fields.

## Warehouses, sellable stock, and supply requests

Warehouses have an `exact` or `inquiry` stock mode. Existing warehouses migrate to `exact`; inquirability is an active `warehouse_stock` row in an `inquiry` warehouse, rather than a numeric balance (the `supply-sources` collection file is unregistered legacy, table `supply_sources_legacy`). Tile products may have an optional cartons-per-pallet factor; new order items snapshot it for historical display.

`warehouses`: unique immutable `code`, `name`, `isActive`; deletion forbidden. `warehouse-stock`: unique `(warehouse, product)`, `inventorySqm` (nonnegative, at most two decimals), `revision`, timestamps; virtual `stockCartons` is derived. The historical `inventorySqm` name denotes the product's primary unit. Direct update/delete is forbidden; controlled reservation/restore/import changes it. Missing balance means zero.

Product type/primary unit cannot change after a balance exists. Packaging changes are checked under a product lock and rejected while open reservations exist.

`supply-requests`: snapshots one customer (`user`), `product` (`productName` from `product.fullName || product.name`, `productSku`, `productImage`, `productType`, `unit`, `salesFactor`, `cartonsPerPallet`), inquiry `warehouse` (`warehouseName`, `warehouseCode`), quantities (`requestedQuantity`, `packageCount`, `roundedQuantity`), estimated pricing (`estimatedUnitPrice`, `estimatedTotal`), `notes`, `status` (`new`, `reviewing`, `supplied`, `unavailable`, `cancelled_by_customer`), `responseDueAt`, lifecycle timestamps, and idempotency fields (`idempotencyKey`, `requestFingerprint`, `fingerprintVersion`). When `warehouse` is omitted (v2 single-warehouse flow), the CMS `beforeValidate` hook deterministically selects the active `inquiry` warehouse (`ORDER BY w.id LIMIT 1`), locks it (`FOR SHARE`), and persists `warehouse`, `warehouseName`, and `warehouseCode`. In `apps/web`, `supplyDraftStore` auto-selects the single inquiry warehouse (`availableWarehouses.length === 1`) or prompts selection when multiple exist; the inquiry FAB displays `۱ مورد قابل استعلام از <نام انبار>` (or `۱ مورد قابل استعلام (<نام‌ها>)` for multiple warehouses), and `warehouseName` is shown in the supply form, activity feed (`ActivityFeedItemSchema`), and supply detail modal.

## Orders

`orders`: unique `orderNumber` (and `trackingNumber`), customer relation `user`, required `warehouse`, `warehouseName`/`warehouseCode` snapshot, `status`, optional `cancelledBy`, items, financial totals, address/notes, timeline and timestamps. API retry keys are customer-scoped hashes, backed by a unique `idempotencyKey`; `requestFingerprint` distinguishes different requests.

Each embedded item persists `product`, `productName` (snapshotted as `productDoc.fullName || productDoc.name` by `_prepare-order.before-validate.ts`), `productSku`, `productType`, `unit`, `salesFactor`, `cartonsPerPallet`, `requestedArea`, `cartonCount`, `deliverableArea`, `unitPrice`, `totalPrice`. Legacy names remain for non-tile quantities; `cartonCount` means whole primary units for other. Older pre-snapshot records can lack `productName`/`productSku` or `cartonsPerPallet`; API and web mapping fall back to populated product `fullName || name`.

Persisted timeline entries contain timestamp/status (and Payload array IDs). They are not a separate full actor/event table. The three-step customer timeline is derived display behavior. `discountAmount` and `taxAmount` are currently set to zero at creation; `finalTotal = subtotal`. Non-cancelled orders can generate a server-side A5 portrait (`148×210mm`) proforma PDF via CMS endpoint `GET /api/orders/proforma-pdf?id=<orderId>` and authenticated API proxy `GET /api/orders/:id/proforma.pdf` (returning `409` on cancelled orders).

## Plans and audit

`plans`: required title/content and assigned `users`; optional `products`, `startsAt`, `expiresAt`, and `isActive`. Tier-targeting, tenor, interest and prepayment fields from the former design document are not persisted plan fields.

`audit-logs`: action/entity, target/details, optional admin relation/name/IP, timestamps. Normal update/create is denied; server hooks write through Local API. Superadmin can read **and delete** logs, so this is not append-only storage against the highest-privilege role.

`otps` persists phone/code/expiry/cooldown/attempts/customer reference.
