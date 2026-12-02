# Catalog Specifications, Inquiry Warehouse UX, and Server-Side A5 Proforma PDF — Implementation & Handover Report

Reviewed: 2026-12-02 (Asia/Tehran)

| Field | Value |
| --- | --- |
| **Execution Window** | `2026-11-30` to `2026-12-02` |
| **Status** | Review fixes verified on isolated PostgreSQL 14; production-backup rehearsal, Alpine and cross-device E2E pending |
| **Scope** | `packages/contract`, `apps/cms`, `apps/api`, `apps/web`, `apps/catalog`, `docs/` |
| **Related Docs** | [Documentation Index](../../README.md) · [Catalog Product Standard](../../standards/catalog-product-standard.md) · [Domain Models](../../product/domain-models.md) · [System Architecture](../../architecture/system-architecture.md) · [Operations Runbook](../../operations/runbook.md) |

---

## 1. Executive Summary & Acceptance Criteria Matrix (R1–R4)

This 6-phase delivery unifies PersianPart 2.0's ceramic/tile catalog naming and technical attributes, surfaces inquiry warehouse names across the customer ordering flow, and replaces client-side HTML-only proforma printing with a deterministic server-side **A5 portrait (`148×210mm`) Typst PDF** pipeline.

1. **Contract SSOT & Computed CMS Naming (R1):** All 12 `glaze` options, 41 ZWNJ-free `color` values (`normalizeProductColor`), `thicknessMm` validation (`0.1`–`200` mm), `computeProductFullName`, `supplyWarehouses`, `warehouseName`, and buyer tax IDs (`nationalCode`, `economicCode`) are exported solely from [`packages/contract`](../../../packages/contract/src/catalog.ts). In `apps/cms`, `fullName` is a stored, indexed, server-computed `useAsTitle` field (`name + color + glaze + dimension` for `tile`, `name.trim()` for `other`) synced across `beforeValidate`, `beforeChange`, `dimensions` `afterChange`, and every downstream collection/query/DTO, backed by an idempotent PostgreSQL migration and backfill module for the 668+ existing products.
2. **Inquiry Warehouse Naming in FAB & Supply Requests (R2):** Customers see exact warehouse attribution directly on the bottom selection FAB (`۱ مورد قابل استعلام از <نام انبار>` for single-warehouse items, slash-separated warehouse names for multi-warehouse items) and persist/view `warehouseName` across the supply request draft, selection form, API submit, CMS `supply-requests` records, activity feed, and detail modal.
3. **Server-Side A5 Proforma PDF & Cross-Device Modal (R3):** `apps/cms` renders A5 portrait (`148×210mm` / `419.53 × 595.28 pt`) PDFs using `@myriaddreamin/typst-ts-node-compiler@0.7.0` and static `Vazirmatn` TTFs, exposed via an authenticated JWT proxy in `apps/api` (`GET /api/orders/:id/proforma.pdf`) with ownership (`404`), cancelled-order (`409`), timeout (`10s`), and `%PDF-` guards, and consumed by a cross-device preview/download/share/print modal in `apps/web` with `@page { size: A5 portrait; margin: 8mm; }` fallback, buyer tax codes, and dimension deduplication.
4. **Orchestration, CTO Reviews, Documentation & Handover (R4):** Every phase underwent `nexload-cto-review` auditing with all P0/P1/P2 findings resolved and re-verified, reference docs were aligned, and post-final-edit verification passed `366/366` unit tests (`+ 6/6` root-cwd `render-proforma.test.ts`), monorepo typechecks, and all four production builds (`exit 0`). Because local PostgreSQL (`127.0.0.1:5432`) was offline (`ECONNREFUSED`) and physical iOS/Android/Desktop devices were not attached, live database migration and cross-device E2E remain explicitly scoped to Section 6.

### Acceptance Criteria Matrix

| Req | Acceptance Criterion | Primary Modules | Status | Verification Basis |
| --- | --- | --- | --- | --- |
| **R1** | 12 `glaze` values, 41 ZWNJ-free `color` values, `normalizeProductColor`, and `computeProductFullName` exported solely from `packages/contract` and consumed across all 4 apps | [`packages/contract/src/catalog.ts`](../../../packages/contract/src/catalog.ts), [`public-catalog.ts`](../../../packages/contract/src/public-catalog.ts) | `PASS` | `public-catalog.test.ts`, `order-activity-feed.test.ts`, repo-wide grep, `pnpm check-types` (`0`) |
| **R1** | `thicknessMm`, `glaze`, and `color` (select) conditional on `tile` in CMS; stored `fullName` computed in `beforeChange` + `dimensions` `afterChange`; `useAsTitle: 'fullName'`; synced across orders, supply requests, QR, product families, stock board, and public catalog | [`products.collection.ts`](../../../apps/cms/src/collections/products/products.collection.ts), [`_compute-full-name.before-change.ts`](../../../apps/cms/src/collections/products/_compute-full-name.before-change.ts), [`_sync-products.after-change.ts`](../../../apps/cms/src/collections/dimensions/_sync-products.after-change.ts) | `PASS` (unit/build) / `MANUAL_PENDING` (live CMS admin UI) | `@persianpart/cms test:unit` (`170/170`), `tsc --noEmit` (`0`), `next build` (`0`); live admin CRUD pending Section 6.C |
| **R1** | Cleanup module & PostgreSQL migration (`push: false`) with edge-case unit tests, `payload-types.ts` regenerated, and `migrate:cms:status` / `migrate:cms` verified | [`20261130-tile-specs-backfill.ts`](../../../apps/cms/src/migration-support/20261130-tile-specs-backfill.ts), [`20261130_120000_tile_specs_and_computed_name.ts`](../../../apps/cms/src/migrations/20261130_120000_tile_specs_and_computed_name.ts), [`payload-types.ts`](../../../apps/cms/src/payload-types.ts) | `PASS` (isolated PostgreSQL 14) / `PENDING` (production backup) | Clean install, populated upgrade, failed preflight with no partial changes, rerun, rollback, and reapply verified in Section 4.1 |
| **R2** | Bottom FAB renders `۱ مورد قابل استعلام از <نام انبار>` for single-warehouse items; `warehouseName` saved and rendered in form, API, `supply-requests`, activity feed, and detail modal | [`_inquiry-cta-label.ts`](../../../apps/web/src/modules/products/product-list/_inquiry-cta-label.ts), [`supply-requests.collection.ts`](../../../apps/cms/src/collections/supply-requests/supply-requests.collection.ts), [`supply-request.ts`](../../../apps/api/src/routers/supply-request.ts) | `PASS` (unit/build) / `MANUAL_PENDING` (live runtime) | `_inquiry-cta-label.test.ts`, `supply-request-draft.test.ts`, `supply-request.test.ts`, `warehouse-stock.helpers.test.ts` |
| **R3** | `GET /api/orders/:id/proforma.pdf` returns valid A5 portrait PDF (`148×210mm`), blocks unauthorized (`401`/`404`) and cancelled (`409`) requests, and `apps/web` modal supports preview/download/share/print without duplicate dimensions | [`render-proforma.ts`](../../../apps/cms/src/modules/proforma-pdf/render-proforma.ts), [`_proforma.endpoint.ts`](../../../apps/cms/src/collections/orders/_proforma.endpoint.ts), [`apps/api/src/server.ts`](../../../apps/api/src/server.ts), [`_use-proforma-pdf.ts`](../../../apps/web/src/modules/orders/order-invoice-modal/_use-proforma-pdf.ts) | `PASS` (unit/build) / `MANUAL_PENDING` (Docker Alpine & devices) | `render-proforma.test.ts` (`6/6` incl. `/MediaBox` `419.53 × 595.28 pt`), `_proforma.endpoint.test.ts`, `proforma-pdf.test.ts`, `_proforma-helpers.test.ts`; Alpine & device E2E in Sections 6.B & 6.C |
| **R4** | Phased execution with CTO reviews per phase, findings resolved, reference docs aligned, post-final-edit `pnpm test:unit`, `pnpm check-types`, `pnpm build` exit `0`, zero git commits, dated handover report saved | [`docs/standards/catalog-product-standard.md`](../../standards/catalog-product-standard.md), [`docs/product/domain-models.md`](../../product/domain-models.md), [`docs/architecture/system-architecture.md`](../../architecture/system-architecture.md), this report | `PASS` | `366/366` unit tests, `pnpm check-types` (`0`), `@persianpart/catalog typecheck` (`0`), `pnpm build` (`0`), `git status --short` clean of commits |

---

## 2. Phase-by-Phase Execution & Architecture Summary (Phases 1–6)

### Phase 1 — Shared Contract & Pure Domain Logic (`packages/contract`)
- **Glaze & Color Vocabularies ([`catalog.ts`](../../../packages/contract/src/catalog.ts)):**
  - `PRODUCT_GLAZE_OPTIONS` / `PRODUCT_GLAZE_VALUES` (`ProductGlazeSchema`, `glazeLabel`) standardize **12** glaze identifiers: `matte` (مات), `matte_punch` (مات پانچ), `matte_porcelain` (مات پرسلان), `matte_punch_porcelain` (مات پانچ پرسلان), `polish` (پولیش), `semi_polish` (سمی پولیش), `super_polish` (سوپر پولیش), `nano_polish` (نانو پولیش), `trans` (ترانس), `silky` (ابریشمی), `leather` (چرمی), `glossy` (براق).
  - `PRODUCT_COLOR_VALUES` / `PRODUCT_COLOR_OPTIONS` (`ProductColorSchema`) standardize **41** ZWNJ-free Persian color strings (e.g., `'قهوه ای تیره'`, `'نسکافه ای'`, `'سرمه ای'`, `'طوسی خیلی تیره'`). `normalizeProductColor` converts Arabic `ي`/`ك` to Persian `ی`/`ک` and collapses ZWNJ/ZWJ/whitespace into a single space, mapping `'قهوه‌ای تیره'` → `'قهوه ای تیره'`.
- **Computed Naming & Additive Schemas:**
  - `computeProductFullName` returns `input.name.trim()` when `productType === 'other'`, and for `tile` joins non-empty `[name, normalizeProductColor(color), glazeLabel(glaze), dimensionName]` with normalized single spaces.
  - Added `ProductThicknessMmSchema` (`z.number().positive().max(200)`), `baseName`, `fullName`, `glaze`, `thicknessMm`, `supplyWarehouses` (`SupplyWarehouseSchema[]` alongside `hasSupplySource`), and `glazes` (`CatalogBrowseInputSchema`) in `catalog.ts`.
  - Extended [`public-catalog.ts`](../../../packages/contract/src/public-catalog.ts) with `glaze` and `thicknessMm` (optional nullable on `PublicCatalogProductSchema` and `.strict()` `PublicCatalogFamilyOptionSchema`), `glazes` in `CatalogCriteriaSchema`, `PublicCatalogBrowseSchema`, and `PublicCatalogFacetsSchema`, plus `ADDITIVE_SETTINGS_KEYS` (`'criteria.glazes'`) in `hasSavedFields` so pre-existing persisted `catalog_settings.policy` documents continue to parse safely.
  - Extended [`order.ts`](../../../packages/contract/src/order.ts) (`CustomerOrderDocumentSchema.user.{nationalCode, economicCode}`) and [`activity-feed.ts`](../../../packages/contract/src/activity-feed.ts) (`warehouseName` on `kind: 'supply'`).

### Phase 2 — Payload CMS Schema, Hooks & Relations (`apps/cms`)
- **Product Schema ([`products.collection.ts`](../../../apps/cms/src/collections/products/products.collection.ts)):**
  - Configured `admin.useAsTitle: 'fullName'`, updated `defaultColumns` to lead with `fullName` and include `thicknessMm`, relabeled `name` as `'نام پایه / طرح'`, and added stored non-virtual `fullName` (`required: true`, `index: true`, `readOnly: true`).
  - Under the specifications tab, converted `color` from text to `select` (`PRODUCT_COLOR_OPTIONS`) and added `glaze` (`select`, `PRODUCT_GLAZE_OPTIONS`) and `thicknessMm` (`number`, `0.1`–`200`, step `0.5`), all conditioned on `!data?.productType || data?.productType === 'tile'`.
- **Hook Pipeline & Audit:**
  - [`_computed-name.ts`](../../../apps/cms/src/collections/products/_computed-name.ts) (`mergeProductFields`, `computeProductFullNameFromDoc`, `validateThicknessMm`), [`_sync-slug-and-dimensions.before-validate.ts`](../../../apps/cms/src/collections/products/_sync-slug-and-dimensions.before-validate.ts), and [`_compute-full-name.before-change.ts`](../../../apps/cms/src/collections/products/_compute-full-name.before-change.ts) clear tile-only fields on `other`, normalize `color`, validate `thicknessMm` (finite, `0 < x <= 200`, `<= 2` decimals), `FOR SHARE`-lock and cache `dimension.name` on `req.context`, merge `originalDoc` + `data` for partial `PATCH` edits, and unconditionally overwrite client-supplied `fullName` server-side.
- **Cross-Collection & Public Catalog Sync:**
  - [`dimensions/_sync-products.after-change.ts`](../../../apps/cms/src/collections/dimensions/_sync-products.after-change.ts) locks connected `tile` rows in deterministic ascending `id` order (`ORDER BY id FOR UPDATE`) within the transaction and recalculates `full_name` when `name`, `width`, or `height` changes.
  - [`orders/_prepare-order.before-validate.ts`](../../../apps/cms/src/collections/orders/_prepare-order.before-validate.ts) snapshots `productName: productDoc.fullName || productDoc.name`.
  - [`supply-requests.collection.ts`](../../../apps/cms/src/collections/supply-requests/supply-requests.collection.ts) snapshots `product.fullName || product.name` and deterministically selects/locks (`ORDER BY w.id LIMIT 1`, `FOR SHARE`) the active inquiry warehouse even when `warehouse` is omitted, persisting `warehouse`, `warehouseName`, and `warehouseCode` while preserving `supplyFingerprintV2` idempotency.
  - Updated [`qr-codes.collection.ts`](../../../apps/cms/src/collections/qr-codes/qr-codes.collection.ts) (`listSearchableFields`), [`product-families.collection.ts`](../../../apps/cms/src/collections/product-families/product-families.collection.ts) (`defaultColumns`), `warehouse-stock` endpoints (`_board.endpoints.ts`, `_import.endpoints.ts`, `_product-stock.endpoints.ts`), [`activity-feed.endpoint.ts`](../../../apps/cms/src/endpoints/activity-feed.endpoint.ts) (`warehouseName`), and public catalog SQL/mappers ([`catalog-query-sql.ts`](../../../apps/cms/src/modules/catalog/catalog-query-sql.ts), [`catalog-mapper.ts`](../../../apps/cms/src/modules/catalog/catalog-mapper.ts), [`catalog-browse.endpoint.ts`](../../../apps/cms/src/endpoints/catalog-browse.endpoint.ts)) with `::text` enum casts on `color`, `glaze`, and `grade`.

### Phase 3 — PostgreSQL Migration & Data Cleanup (`apps/cms`)
- **Pure Backfill Engine ([`20261130-tile-specs-backfill.ts`](../../../apps/cms/src/migration-support/20261130-tile-specs-backfill.ts)):** `normalizeExistingProductRow` and `assertValidNormalizedColors` handle `'قهوه‌ای تیره'` → `'قهوه ای تیره'`, zero out `color`/`glaze`/`thicknessMm` and keep `fullName = name.trim()` for `other`, extract parenthesized/trailing thickness tokens (e.g. `(۲۰ میل)`, `(14میل)`, `(16mm)`) into `thicknessMm`, strip longest-match trailing glaze suffixes (preserving stem words such as `ماتیسا مات` or `لعابدار`), remove repeated matching color and glaze suffixes and trailing equivalents of the linked dimension, and recompute `fullName`.
- **Transactional Migration ([`20261130_120000_tile_specs_and_computed_name.ts`](../../../apps/cms/src/migrations/20261130_120000_tile_specs_and_computed_name.ts)):** Registered in [`migrations/index.ts`](../../../apps/cms/src/migrations/index.ts). Locks products before reading legacy values, validates colors before any mutations, and stores original and migrated values for changed names and colors in `product_tile_specs_20261130_rollback`. It converts `color` to an enum, adds `glaze`, `thickness_mm`, and indexed non-null `full_name`, and skips the backfill if its rollback table already exists. In rehearsal, `down()` restores each saved legacy field that still matches its migrated value and removes the new columns and rollback table.
- **Generated Types:** Regenerated [`payload-types.ts`](../../../apps/cms/src/payload-types.ts) with `fullName`, `glaze`, `thicknessMm`, and the 41-value `color` union.

### Phase 4 — Server-Side Typst A5 Proforma PDF (`apps/cms` + `apps/api`)
- **Assets & Bundling:** Added `@myriaddreamin/typst-ts-node-compiler@0.7.0` (`darwin-arm64`, `linux-x64-musl`, `linux-arm64-musl` in [`pnpm-lock.yaml`](../../../pnpm-lock.yaml)), static `Vazirmatn-{Regular,Bold,ExtraBold}.ttf` in `apps/cms/public/fonts/`, and `persian-part-logo.png` in `apps/cms/public/assets/`. [`apps/cms/next.config.ts`](../../../apps/cms/next.config.ts) adds `@myriaddreamin/typst-ts-node-compiler` to `serverExternalPackages` and traces `./public/fonts/*.ttf` and `./public/assets/*` via `outputFileTracingIncludes`.
- **Typst Renderer ([`render-proforma.ts`](../../../apps/cms/src/modules/proforma-pdf/render-proforma.ts) & [`toman-words.ts`](../../../apps/cms/src/modules/proforma-pdf/toman-words.ts)):**
  - Uses a singleton `NodeCompiler` over virtual workspace `/proforma-virtual` with `evictCache(10)` after each render.
  - Enforces `#set page(paper: "a5", flipped: false, margin: (top: 8mm, bottom: 11mm, x: 8mm))` (`419.53 × 595.28 pt`), `#set text(font: "Vazirmatn", dir: rtl, lang: "fa", size: 8pt)`, repeating table headers (`table.header(repeat: true)`), non-breaking summary/signature blocks (`block(breakable: false)`), `#t("...")` string-literal escaping (`toTypstStringLiteral`) preventing Typst markup injection, Jalali `Asia/Tehran` dates, `nationalCode`/`economicCode`, and orientation-symmetric/boundary-safe `shouldAppendDimension`.
- **Endpoints:**
  - CMS [`_proforma.endpoint.ts`](../../../apps/cms/src/collections/orders/_proforma.endpoint.ts) (`GET /api/orders/proforma-pdf?id=<orderId>`) restricts access to `superadmin`, `manager`, `support`, `service` (excluding `editor`), loads `depth: 2`, returns `409` on cancelled orders, and streams `application/pdf` with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
  - API `createProformaPdfHandler` in [`apps/api/src/server.ts`](../../../apps/api/src/server.ts) (`GET /api/orders/:id/proforma.pdf`) enforces JWT/account checks via `createContext` (`401`/`403`/`503`), order ownership via `findAndAuthorizeOrder` (`404`), cancelled-order blocking (`409`), a 10-second `AbortSignal.any` upstream timeout (`DEFAULT_PROFORMA_UPSTREAM_TIMEOUT_MS = 10_000`, `504`/`502`), `%PDF-` magic-byte & `Content-Type` verification, and sanitized `Content-Disposition: inline; filename="proforma-<orderNumber>.pdf"`.

### Phase 5 — API, Catalogs, FAB Inquiry & Cross-Device A5 Modal (`apps/api`, `apps/web`, `apps/catalog`)
- **API ([`apps/api`](../../../apps/api/src/routers/warehouse-stock.helpers.ts)):** `attachWarehouseStock` builds deterministically ordered (`id` ascending) `supplyWarehouses` alongside `hasSupplySource`; `catalog.ts`, `catalog-sync.ts`, and `router.helpers.ts` search/project `fullName`, `baseName`, `glaze`, `thicknessMm`, normalized `color`, and `glazes` filters; `order.helpers.ts` preserves `user.{nationalCode, economicCode}` and `productName`; `supply-request.ts` and `activity-feed.ts` forward `warehouseId` and `warehouseName`.
- **Inquiry UX (`apps/web`):** [`_inquiry-cta-label.ts`](../../../apps/web/src/modules/products/product-list/_inquiry-cta-label.ts) renders `۱ مورد قابل استعلام از <نام انبار>` for single-warehouse items and `۱ مورد قابل استعلام (<نام۱> / <نام۲>)` for multi-warehouse items in [`_product-order-cta.tsx`](../../../apps/web/src/modules/products/product-list/_product-order-cta.tsx). [`supply-request-draft.ts`](../../../apps/web/src/modules/supply-requests/supply-request-draft.ts) and [`supply-request-form.tsx`](../../../apps/web/src/modules/supply-requests/supply-request-form/supply-request-form.tsx) display a single-warehouse chip or multi-warehouse `RadioGroup`, while [`_activity-supply-card.tsx`](../../../apps/web/src/modules/orders/activity-feed/_activity-supply-card.tsx) and [`_supply-detail-modal.tsx`](../../../apps/web/src/modules/orders/activity-feed/_supply-detail-modal.tsx) display `warehouseName`.
- **Specs & Filters (`apps/web` & `apps/catalog`):** Both apps render `ضخامت` (`{toPersianDigits(thicknessMm)} میلی‌متر`), `نوع لعاب` (`glazeLabel`), and `رنگ` exclusively for `tile` products (`_product-spec-items.ts` in each app) and wire `glazes` filters across URL search params, offline browse (`_browse-offline.ts`), filter drawers (`_glaze-filter.tsx`, `_catalog-filters.tsx`, `_catalog-filter-drawer.tsx`), and `filterCount`.
- **Proforma A5 Modal (`apps/web`):** [`_use-proforma-pdf.ts`](../../../apps/web/src/modules/orders/order-invoice-modal/_use-proforma-pdf.ts), [`order-invoice-modal.tsx`](../../../apps/web/src/modules/orders/order-invoice-modal/order-invoice-modal.tsx), [`_invoice-buyer-card.tsx`](../../../apps/web/src/modules/orders/order-invoice-modal/_invoice-buyer-card.tsx), [`_invoice-items-table.tsx`](../../../apps/web/src/modules/orders/order-invoice-modal/_invoice-items-table.tsx), [`_proforma-helpers.ts`](../../../apps/web/src/modules/orders/order-invoice-modal/_proforma-helpers.ts), and [`globals.css`](../../../apps/web/src/styles/globals.css) provide a `max-w-[560px]` A5 preview, buyer `nationalCode`/`economicCode`, `shouldShowItemDimension` deduplication, per-order cached `Blob` URL with `ObjectURL` cleanup, desktop/Android download vs iOS Blob open, Web Share API (`sharePdf`), and hidden-`iframe` PDF printing with offline/mobile fallback to HTML `@page { size: A5 portrait; margin: 8mm; }`.

### Phase 6 — Documentation Alignment, Verification & Final Remediation
- Aligned [`catalog-product-standard.md`](../../standards/catalog-product-standard.md), [`domain-models.md`](../../product/domain-models.md), and [`system-architecture.md`](../../architecture/system-architecture.md) with zero broken links.
- Ran full monorepo verification (`366/366` tests, typechecks, all 4 builds), conducted the final CTO readiness review, fixed both `[P2]` findings in `render-proforma.ts` (Turbopack `/*turbopackIgnore: true*/` eliminating `.nft.json` over-tracing and `shouldAppendDimension` orientation/boundary parity), and re-verified the complete suite cleanly.

---

## 3. CTO Review Ledger & Resolved Findings

All phase and final reviews used `nexload-cto-review` (read-only audit; fixes executed in separate worker passes and re-verified).

| Review Pass | Scope | Score & Verdict | Findings Identified | Resolution & Re-Verification |
| --- | --- | --- | --- | --- |
| `critic_p1_cto` | Phase 1 (`packages/contract`) | `6.5/10` — `Blocked` | **P0:** `StoredCatalogSettingsSchema` rejected legacy `catalog_settings.policy` lacking `criteria.glazes`. **P1:** Non-optional `glaze`/`thicknessMm` broke `apps/catalog` TS check. **P2:** `order-activity-feed.test.ts` not wired into `test:unit`. | Fixed by `worker_p1_fix`: path-qualified `ADDITIVE_SETTINGS_KEYS` in `hasSavedFields`, optional nullable fields on `PublicCatalogProductSchema` / `PublicCatalogFamilyOptionSchema`, wired test into `apps/cms/package.json`. |
| `critic_p1_cto_r2` | Phase 1 Re-Review | `9.5/10` — `Approved` | None | Closed P0, P1, P2; `pnpm check-types` (`0`) and `pnpm test:unit` (`0`) verified. |
| `critic_p2_cto` | Phase 2 (`apps/cms`) | `8.5/10` — `Approved with minor issues` | **P2:** `dimensions/_sync-products.after-change.ts` locked `products ... FOR UPDATE` without `ORDER BY id`, breaking multi-row lock order invariant. | Fixed in Phase 3 (`ORDER BY id` added before `FOR UPDATE` + SQL assertion in `_sync-products.after-change.test.ts`); verified closed in `critic_p3_cto`. |
| `critic_p3_cto` | Phase 3 (`apps/cms` Migration & Types) | `6.5/10` — `Blocked` | **P0:** Converting `products.color` to `enum_products_color` broke 4 uncast raw SQL expressions comparing/coalescing `color` against `''` / `'استاندارد'` in `catalog-query-sql.ts` and `catalog-browse.endpoint.ts` (`22P02`). | Fixed by `worker_p3_p0fix`: added `::text` casts across all 4 expressions + regression tests in `catalog-query-sql.test.ts` and `catalog-browse.endpoint.test.ts`. |
| `critic_p3_cto_r2` | Phase 3 Re-Review | `9.5/10` — `Approved` | None | Exhaustive grep confirmed zero uncast `color`/`glaze` SQL literals; `276/276` tests and `pnpm check-types` (`0`) passed. |
| `critic_p4_cto` | Phase 4 (`apps/cms` + `apps/api` A5 PDF) | `8.5/10` — `Approved with minor issues` | **P2:** `apps/api/src/server.ts::createProformaPdfHandler` forwarded `c.req.raw.signal` without a server-side upstream timeout budget. | Fixed in Task 5.1: added `AbortSignal.any` with `DEFAULT_PROFORMA_UPSTREAM_TIMEOUT_MS = 10_000` (`504`/`502`) + stalled-fetch unit test in `proforma-pdf.test.ts`; verified closed in `critic_p5_cto_r2`. |
| `critic_p5_cto_r2` | Phase 5 (`apps/api`, `apps/web`, `apps/catalog`) | `8.5/10` — `Approved with minor issues` | **P2:** `apps/web` `shouldShowItemDimension` in `_proforma-helpers.ts` missed reversed `height×width` ordering and `✖` separator. | Fixed by `worker_p5_fix`: normalized `x`, `×`, `*`, `✕`, `✖` and added `height×width` candidate matching (`121/121` web tests); verified closed in `critic_final_cto`. |
| `critic_final_cto` | End-to-End Readiness (Phases 1–6) | `8.5/10` — `Approved with minor issues` | **P2 #1:** Dynamic `fs` access in `render-proforma.ts:96` caused Turbopack warning and over-traced `.nft.json` (`700`/`770` non-`node_modules` files). **P2 #2:** Server-side `shouldAppendDimension` lacked `height×width` symmetry & non-digit boundary anchors. | Fixed by `worker_final_fix`: `/*turbopackIgnore: true*/` on `fs.existsSync`/`fs.readFileSync` + parity update to `shouldAppendDimension` & `render-proforma.test.ts`; re-verified cleanly across all workspaces. |

---

## 4. Final Verification Evidence (Post-Final Edit, 2026-12-02)

All automated checks below were executed after the final code edit (`worker_final_fix`) from `/Users/mm25zamanian/Codes/persianpartshop.ir` with zero skipped or cancelled tests.

| Check / Command | Scope | Exit Code | Observed Result |
| --- | --- | --- | --- |
| `pnpm test:unit` | All 4 workspace test suites | `0` | **`366 / 366` passed, `0` failed, `0` skipped** (`@persianpart/catalog`: `27` via `tsx --test`; `@persianpart/cms`: `170` via `tsx --test`, incl. `packages/contract/{public-catalog,order-activity-feed}.test.ts`; `@persianpart/api`: `48` via `bun test`; `@persianpart/web`: `121` via `bun test src`) |
| `pnpm exec tsx --test apps/cms/src/modules/proforma-pdf/render-proforma.test.ts` | Monorepo root CWD Typst PDF resolution & A5 checks | `0` | **`6 / 6` passed** (verifies `%PDF-`, `Vazirmatn` font embedding, single-page & 30-item multi-page A5 `/MediaBox` `419.53 × 595.28 pt`, injection payloads, and symmetric/boundary-safe `shouldAppendDimension`) |
| `pnpm check-types` | Monorepo recursive `tsc --noEmit` | `0` | Clean across all 5 workspaces (`packages/contract`, `apps/cms`, `apps/api`, `apps/web`, `apps/catalog`) |
| `pnpm --filter @persianpart/catalog typecheck` | Catalog Next.js TypeScript check | `0` | Clean (`tsc --noEmit`) |
| `pnpm build` | `build:cms`, `build:api`, `build:web`, `build:catalog` | `0` | All 4 production builds succeeded (`Next.js 16.3.8 Turbopack`, `tsc`, `Vite 8.3.2` + PWA `sw.js`). **Zero Turbopack dynamic-filesystem tracing warnings** on `render-proforma.ts`. |
| `.nft.json` trace inspection (`apps/cms/.next/server/...`) | Build output tracing precision after `/*turbopackIgnore: true*/` | — | `api/[...slug]/route.js.nft.json`: reduced from `700` to **`59`** non-`node_modules` files (`926` total). `admin/[[...segments]]/page.js.nft.json`: reduced from `770` to **`129`** non-`node_modules` files (`988` total). Neither includes `Dockerfile` or `media/*`, while `public/fonts/Vazirmatn-*.ttf` and `public/assets/persian-part-logo.png` remain traced. |
| `pnpm migrate:cms:status` (pre-fix baseline check, `worker_p6_t2`) | Local `apps/cms/.env` (`127.0.0.1:5432`) | `1` | **`ECONNREFUSED 127.0.0.1:5432`** (local PostgreSQL stopped -> deferred to Section 6.A). |
| `git status --short` | Repository working tree | `0` | **`83` modified (`M`) + `34` untracked (`??`)** prior to adding this report; **zero git commits created** (`AGENTS.md` §7). Includes benign generated `apps/catalog/next-env.d.ts` update from `next build` (`.next/dev/types/*` → `.next/types/*`). |

*(Non-blocking pre-existing bundler notices in `apps/web` Vite build: `index-*.js` chunk size `> 500 kB` and `vite-plugin-pwa` `inlineDynamicImports` deprecation notice.)*

---

### 4.1 Follow-up verification after the migration review

- Payload discovery now sees only migration modules. The helper and its tests live in `apps/cms/src/migration-support/`.
- `pnpm migrate:cms` applied the complete chain to an empty PostgreSQL 14 database and upgraded a separate database populated under the preceding schema. The rehearsal covered invalid legacy color rejection without partial changes, repeated execution, `migrate:cms:status`, data-aware `migrate:down`, and reapplication. Rollback restored the original names and colors where applicable, preserved subsequent edits to those fields, and preserved product creation and deletion.
- A direct replay of `up()` preserved the product rows, rollback values, and offline source revisions.
- `catalog.list` returns empty pagination for unknown color, glaze, or grade filters before querying Payload. Valid normalized colors, glaze labels and IDs, and grade IDs still reach their filters.
- All 369 unit tests, the monorepo typecheck, and all four production builds passed after the review fixes. The PostgreSQL rehearsal used synthetic data. Production-backup rehearsal and device verification remain pending.

## 5. Complete Changed & Added File Inventory

### `packages/contract`
- **Modified:** `packages/contract/src/activity-feed.ts`, `packages/contract/src/catalog.ts`, `packages/contract/src/order.ts`, `packages/contract/src/public-catalog.ts`, `packages/contract/src/public-catalog.test.ts`
- **Added:** `packages/contract/src/order-activity-feed.test.ts`

### `apps/cms`
- **Modified:** `apps/cms/next.config.ts`, `apps/cms/package.json`, `apps/cms/src/payload-types.ts`, `apps/cms/src/collections/dimensions/_sync-products.after-change.ts`, `apps/cms/src/collections/orders/_prepare-order.before-validate.ts`, `apps/cms/src/collections/orders/orders.collection.ts`, `apps/cms/src/collections/product-families/product-families.collection.ts`, `apps/cms/src/collections/products/_sync-slug-and-dimensions.before-validate.test.ts`, `apps/cms/src/collections/products/_sync-slug-and-dimensions.before-validate.ts`, `apps/cms/src/collections/products/products.collection.ts`, `apps/cms/src/collections/qr-codes/qr-codes.collection.ts`, `apps/cms/src/collections/supply-requests/supply-requests.collection.ts`, `apps/cms/src/collections/warehouse-stock/_board.endpoints.ts`, `apps/cms/src/collections/warehouse-stock/_import.endpoints.ts`, `apps/cms/src/collections/warehouse-stock/_product-stock.endpoints.ts`, `apps/cms/src/endpoints/activity-feed.endpoint.ts`, `apps/cms/src/endpoints/catalog-browse.endpoint.ts`, `apps/cms/src/migrations/index.ts`, `apps/cms/src/modules/catalog/catalog-mapper.test.ts`, `apps/cms/src/modules/catalog/catalog-mapper.ts`, `apps/cms/src/modules/catalog/catalog-policy.test.ts`, `apps/cms/src/modules/catalog/catalog-policy.ts`, `apps/cms/src/modules/catalog/catalog-query-sql.test.ts`, `apps/cms/src/modules/catalog/catalog-query-sql.ts`, `apps/cms/src/modules/catalog/catalog-query-types.ts`, `apps/cms/src/modules/catalog/catalog-service.ts`
- **Added:** `apps/cms/public/assets/persian-part-logo.png`, `apps/cms/public/fonts/Vazirmatn-Bold.ttf`, `apps/cms/public/fonts/Vazirmatn-ExtraBold.ttf`, `apps/cms/public/fonts/Vazirmatn-Regular.ttf`, `apps/cms/src/collections/dimensions/_sync-products.after-change.test.ts`, `apps/cms/src/collections/orders/_proforma.endpoint.ts`, `apps/cms/src/collections/orders/_proforma.endpoint.test.ts`, `apps/cms/src/collections/products/_compute-full-name.before-change.ts`, `apps/cms/src/collections/products/_computed-name.ts`, `apps/cms/src/collections/products/_computed-name.test.ts`, `apps/cms/src/endpoints/catalog-browse.endpoint.test.ts`, `apps/cms/src/migration-support/20261130-tile-specs-backfill.ts`, `apps/cms/src/migration-support/20261130-tile-specs-backfill.test.ts`, `apps/cms/src/migrations/20261130_120000_tile_specs_and_computed_name.ts`, `apps/cms/src/migration-support/20261130-tile-specs-migration.test.ts`, `apps/cms/src/modules/proforma-pdf/render-proforma.ts`, `apps/cms/src/modules/proforma-pdf/render-proforma.test.ts`, `apps/cms/src/modules/proforma-pdf/toman-words.ts`

### `apps/api`
- **Modified:** `apps/api/src/server.ts`, `apps/api/src/routers/activity-feed.ts`, `apps/api/src/routers/catalog-record.test.ts`, `apps/api/src/routers/catalog-sync.ts`, `apps/api/src/routers/catalog.ts`, `apps/api/src/routers/order.helpers.ts`, `apps/api/src/routers/router.helpers.ts`, `apps/api/src/routers/supply-request.ts`, `apps/api/src/routers/warehouse-stock.helpers.ts`
- **Added:** `apps/api/src/proforma-pdf.test.ts`, `apps/api/src/routers/order.helpers.test.ts`, `apps/api/src/routers/supply-request.test.ts`, `apps/api/src/routers/warehouse-stock.helpers.test.ts`

### `apps/web`
- **Modified:** `apps/web/src/styles/globals.css`, `apps/web/src/modules/catalog/_browse-offline.ts`, `apps/web/src/modules/catalog/_browse-offline.test.ts`, `apps/web/src/modules/catalog/catalog-mapper.ts`, `apps/web/src/modules/catalog/catalog-mapper.test.ts`, `apps/web/src/modules/catalog/product-filters.ts`, `apps/web/src/modules/catalog/product-store.ts`, `apps/web/src/modules/catalog/product-types.ts`, `apps/web/src/modules/orders/activity-feed/_activity-supply-card.tsx`, `apps/web/src/modules/orders/activity-feed/_supply-detail-modal.tsx`, `apps/web/src/modules/orders/build-reorder-draft.ts`, `apps/web/src/modules/orders/order-invoice-modal/_invoice-action-bar.tsx`, `apps/web/src/modules/orders/order-invoice-modal/_invoice-buyer-card.tsx`, `apps/web/src/modules/orders/order-invoice-modal/_invoice-items-table.tsx`, `apps/web/src/modules/orders/order-invoice-modal/order-invoice-modal.tsx`, `apps/web/src/modules/orders/order-mapper.ts`, `apps/web/src/modules/orders/order-mapper.test.ts`, `apps/web/src/modules/orders/order-types.ts`, `apps/web/src/modules/products/filter-drawer/filter-drawer.tsx`, `apps/web/src/modules/products/product-bottom-sheet/_product-spec-grid.tsx`, `apps/web/src/modules/products/product-list/_product-order-cta.tsx`, `apps/web/src/modules/products/product-list/product-list.view.tsx`, `apps/web/src/modules/supply-requests/supply-request-draft.ts`, `apps/web/src/modules/supply-requests/supply-request-form/_use-supply-request-form.ts`, `apps/web/src/modules/supply-requests/supply-request-form/supply-request-form.tsx`, `apps/web/src/modules/supply-requests/use-supply-submission.ts`
- **Added:** `apps/web/src/modules/catalog/product-filters.test.ts`, `apps/web/src/modules/orders/order-invoice-modal/_proforma-helpers.ts`, `apps/web/src/modules/orders/order-invoice-modal/_proforma-helpers.test.ts`, `apps/web/src/modules/orders/order-invoice-modal/_use-proforma-pdf.ts`, `apps/web/src/modules/products/filter-drawer/_glaze-filter.tsx`, `apps/web/src/modules/products/product-bottom-sheet/_product-spec-items.ts`, `apps/web/src/modules/products/product-bottom-sheet/_product-spec-items.test.ts`, `apps/web/src/modules/products/product-list/_inquiry-cta-label.ts`, `apps/web/src/modules/products/product-list/_inquiry-cta-label.test.ts`, `apps/web/src/modules/supply-requests/supply-request-draft.test.ts`

### `apps/catalog`, `docs/`, & Workspace Root
- **Modified (`apps/catalog`):** `apps/catalog/next-env.d.ts` *(build-generated)*, `apps/catalog/src/components/product-card.tsx`, `apps/catalog/src/lib/catalog-cms.test.ts`, `apps/catalog/src/lib/catalog-search.ts`, `apps/catalog/src/lib/catalog-search.test.ts`, `apps/catalog/src/lib/format.ts`, `apps/catalog/src/modules/catalog/_catalog-filter-drawer.tsx`, `apps/catalog/src/modules/catalog/_catalog-filters.tsx`, `apps/catalog/src/modules/product/_product-gallery.tsx`, `apps/catalog/src/modules/product/_product-share-metadata.ts`, `apps/catalog/src/modules/product/_product-share-metadata.test.ts`, `apps/catalog/src/modules/product/_product-specifications.tsx`, `apps/catalog/src/modules/product/product.view.tsx`
- **Added (`apps/catalog`):** `apps/catalog/src/lib/format.test.ts`, `apps/catalog/src/modules/product/_product-spec-items.ts`, `apps/catalog/src/modules/product/_product-spec-items.test.ts`
- **Modified (`docs/` & Root):** `docs/architecture/system-architecture.md`, `docs/product/domain-models.md`, `docs/standards/catalog-product-standard.md`, `pnpm-lock.yaml`
- **Added (`docs/`):** `docs/superpowers/reports/2026-12-02-catalog-supply-a5-proforma-handover.md` *(this report)*

---

## 6. Deployment Rehearsal & Cross-Device Verification

Section 4.1 records the isolated PostgreSQL results. The production-data, Alpine, and device checks below remain pending.

### A. PostgreSQL Backup & Migration Execution (668+ Existing Products)

In [`docker-compose.yml`](../../../docker-compose.yml), the one-shot `migration` service (`pnpm --filter @persianpart/cms migrate`) executes before `cms`, `api`, and `catalog` start (`push: false` in Payload). **Take a backup, rehearse on a clone, and pause catalog and dimension writes during the production migration.**

1. **Create a pre-migration backup (`pg_dump` custom format):**
   ```bash
   pg_dump --format=custom --no-owner --no-acl \
     --file="persianpart_cms_pre_20261130_$(date +%Y%m%d_%H%M%S).dump" \
     "$DATABASE_URL"
   ```
2. **Rehearse on a staging or local clone first:**
   ```bash
   # Load backup into a disposable DB, then inspect pending migrations:
   pnpm migrate:cms:status
   # Run migration (sets DISABLE_SMS=true only if running seed/hooks; migration itself is SQL-only):
   pnpm migrate:cms
   ```
   - Verify that the status shows this migration as pending before rehearsal. If the clone reports it as applied, check that `product_tile_specs_20261130_rollback` exists to identify the reviewed version.
   - The migration lists offending product IDs and colors before changing schema or data if any tile has a color outside the 41 normalized values. Review proposed corrections on the clone before changing source data.
3. **Post-migration SQL checks.** Confirm zero missing names or invalid `other` specifications, then review the sample rows for transcription and suffix correctness.
   ```sql
   -- 1. All 'other' products must have cleared tile-only specs and full_name = BTRIM(name)
   SELECT id, name, full_name, color, glaze, thickness_mm
   FROM products
   WHERE product_type::text = 'other'
     AND (color IS NOT NULL OR glaze IS NOT NULL OR thickness_mm IS NOT NULL OR full_name <> BTRIM(name));

   -- 2. Verify extracted thickness_mm on previously parenthesized items (e.g., 20mm) and zero empty full_name
   SELECT COUNT(*) AS missing_full_name FROM products WHERE full_name IS NULL OR BTRIM(full_name) = '';
   SELECT id, name, thickness_mm, glaze, color, full_name FROM products WHERE thickness_mm IS NOT NULL LIMIT 20;

   -- 3. Sample potential legacy suffix conflicts for manual review
   SELECT id, name, color::text, glaze::text, full_name
   FROM products
   WHERE product_type::text <> 'other'
     AND (
       (color IS NOT NULL AND full_name LIKE '%' || color::text || '%' || color::text || '%')
       OR name ~ '\(\s*[0-9۰-۹٠-٩]+(?:\.[0-9۰-۹٠-٩]+)?\s*(?:میل(?:\s*متر)?|mm)\s*\)'
     );

   -- 4. Smoke-check raw SQL enum/text queries (must not raise PostgreSQL 22P02)
   SELECT DISTINCT color::text AS color FROM products WHERE color IS NOT NULL AND color::text <> '';
   SELECT DISTINCT glaze::text AS glaze FROM products WHERE glaze IS NOT NULL AND glaze::text <> '';
   ```
4. **Production rollback uses the backup from step 1**, as described in the [operations runbook](../../operations/runbook.md). The rehearsal-only `down()` restores legacy name and color values where the corresponding migrated values still match. It removes the new columns, including glaze and thickness values entered after the upgrade.

### B. Docker Alpine Native Addon & Container Smoke

1. Build and start the stack (`cms`, `api`, `catalog`, `web`, `migration`) using [`docker-compose.yml`](../../../docker-compose.yml) (which builds [`apps/cms/Dockerfile`](../../../apps/cms/Dockerfile) with `libc6-compat` on `node:22-alpine`).
2. Confirm `@myriaddreamin/typst-ts-node-compiler` (`linux-x64-musl` / `linux-arm64-musl`), `apps/cms/public/fonts/Vazirmatn-*.ttf`, and `apps/cms/public/assets/persian-part-logo.png` load inside the running `cms` container without native module or missing-file errors.
3. Request `GET /api/orders/:id/proforma.pdf` (with a valid customer bearer token owning `:id`):
   - Confirm `200 OK`, `Content-Type: application/pdf`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.
   - Inspect the downloaded PDF metadata/dimensions (`pdfinfo` or PDF viewer) and verify page size is **`148 × 210 mm` (`419.53 × 595.28 pt`, A5 portrait)**.
   - Confirm `401` without JWT, `404` for another customer's order ID, and `409` for a cancelled order.

### C. Runtime & Cross-Device E2E Checklist

1. **CMS Admin Panel (`apps/cms`):**
   - Create and `PATCH`-edit a `tile` product (changing only price or color): verify `fullName` stays complete (`name + color + glaze + dimension`), `readOnly`, and used as title across `orders`, `supply-requests`, `qr-codes`, `product-families`, and the `warehouse-stock` board.
   - Switch or create an `other` product: verify `color`, `glaze`, `thicknessMm`, and `dimension` inputs hide/clear to `null` and `fullName = name.trim()`.
   - Rename an active `Dimension` (or change `width`/`height`): verify connected `tile` products automatically update `full_name` in PostgreSQL.
2. **FAB Inquiry & Supply Request Flow (`apps/web`):**
   - Select a product linked to one inquiry warehouse (e.g., `انبار کارخانه`): verify the bottom FAB reads **`۱ مورد قابل استعلام از انبار کارخانه`**.
   - Select a multi-inquiry-warehouse product: verify slash-separated warehouse names on FAB and `RadioGroup` selection in the supply request modal.
   - Submit the request and confirm `warehouseName` renders in the activity feed card and detail modal and persists in CMS `supply-requests`.
3. **Catalog Specs & Filters (`apps/web` & `apps/catalog`):**
   - Open a `tile` product vs an `other` product in both `apps/web` (bottom sheet) and `apps/catalog` (product page): verify `ضخامت (میلی‌متر)`, `نوع لعاب`, and `رنگ` appear only for `tile`.
   - Filter by `glazes` (plus `colors` and search) in both apps (including offline mode in `apps/web` and `filterCount` in `apps/catalog`).
4. **Proforma A5 PDF Modal (`apps/web` — Desktop, Android Chrome, iOS Safari & Standalone PWA):**
   - Test a **3-item order** (single A5 page) and a **>20-item order** (multi-page with repeating table header `table.header(repeat: true)` and non-split signature/summary footer).
   - Verify buyer `کد ملی` / `کد اقتصادی` display when populated on the customer account and confirm dimensions are **not** duplicated beside `productName` when already present in the title (both in PDF and HTML fallback).
   - Exercise **Preview**, **Download / Save to Files** (including iOS Safari / standalone PWA Blob tab behavior), **Share** (`navigator.share` file sheet on Android Chrome & iOS Safari/PWA), and **Print** (desktop PDF iframe print + offline/mobile A5 `@page` HTML print fallback).
