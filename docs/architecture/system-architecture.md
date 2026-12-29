# 05 — Architecture, contracts and deployment configuration

Reviewed: 2026-12-02. Deployed infrastructure state is [UNKNOWN]; repository configuration is described below.

## Runtime boundaries

```mermaid
flowchart LR
    Web[React SPA] -->|oRPC over HTTP| API[Hono on Bun]
    Web -->|Bearer JWT GET /api/orders/:id/proforma.pdf| API
    Catalog[Next.js public Catalog / ISR] -->|Payload SDK / admins API key| CMS
    API -->|Payload REST SDK and service key| CMS[Payload on Next.js]
    API -->|Service API-Key GET /api/orders/proforma-pdf| CMS
    CMS -->|Local API and transactions| DB[(PostgreSQL)]
    CMS -->|Typst NodeCompiler + Vazirmatn TTF| PDF[A5 Portrait PDF]
    Web -.-> Contract[packages/contract]
    API -.-> Contract
    Catalog -.-> Contract
    CMS --> Media[(Shared media volume)]
    API --> Media
    CDN[CDN service] --> Media
```

`pnpm` workspaces cover `apps/*` and `packages/*`; package manager is pinned in root `package.json`. `apps/web` uses React 19, TypeScript 7, Vite 8, TanStack Router/Query, HeroUI v3 and Tailwind v4. API/CMS TypeScript versions come from their own manifests and must not be described as uniformly TypeScript 7. Bun is the API runtime, not the package manager.

API business data goes through [CMS SDK](../../apps/cms/src/sdk.ts); the running API does not use a local Payload database engine for normal commerce requests. The CMS package exposes a pure inventory helper subpath used for consistent selling factors. Local Payload exists for migrations, seed and administrative server code.

## Actual contract surface

`supplyRequest` defines preview, submit, list, detail and cancel in the shared contract. `supplyRequest.preview` returns deterministically sorted `warehouses` (`SupplyWarehouseSchema`), `supplyRequest.submit` accepts an optional `warehouseId` (auto-assigned deterministically in CMS when omitted), and both `SupplyRequestSchema` and `ActivityFeedItemSchema` (`kind: 'supply'`) carry `warehouseName` (plus `warehouseCode` on `SupplyRequestSchema`). The API maps CMS snapshots into a customer DTO and scopes history to the authenticated customer. CMS owns final validation, snapshots and serialized status transitions; inquiry stock is excluded from exact warehouse availability and reservations.

The root [appContract](../../packages/contract/src/index.ts) exports `health`, `echo`, `auth`, `catalog`, `shopping`, `customer`, `user`, `order`, `plan`, `warehouse`, `supplyRequest`, `activityFeed` and `offline`. Catalog uses separate shared Zod `catalogOperations` for native CMS REST reads, independently of the commerce oRPC router. There is no `system` router in the current root, despite a stale source comment referring to it.

[`packages/contract/src/catalog.ts`](../../packages/contract/src/catalog.ts) is the SSOT for tile specifications and computed naming: `PRODUCT_GLAZE_OPTIONS` (12 values), `PRODUCT_COLOR_OPTIONS` (41 normalized values) with `normalizeProductColor`, `ProductThicknessMmSchema` (`0.1`–`200` mm), and `computeProductFullName`. Commerce catalog DTOs (`CatalogProductSchema`, `CatalogProductDetailSchema`, `CatalogRecordSchema`) include `baseName`, `fullName`, `glaze`, `thicknessMm`, and `supplyWarehouses` (alongside `hasSupplySource`), while `CatalogBrowseInputSchema` and `PublicCatalogBrowseSchema` / `PublicCatalogFacetsSchema` support `glazes` filtering/faceting. Both commerce API mappers and CMS public catalog mappers populate customer-facing `name` from `fullName || name`.

Relevant names are `auth.session`, `catalog.getById`, `order.pricing.validateCart`, `order.submit`, `order.cancel`, `order.prepareReorder`, `warehouse.availability`, and `shopping.createOrder`. The latter delegates to the same submit implementation. Do not use former conceptual names such as `getBySlug`, `cancelByCustomer`, `system.previewCsvImport` or `getGlobalConfig` as executable API documentation.

`catalog.getByQrToken` performs an exact permission-checked QR token lookup, independent of the initial 500-item catalog page; `catalog.listQrTokens` returns the authorized `token → productId` map for offline use. On the public catalog side, CMS exposes the `qr` operation (`POST /api/catalog/qr`) to resolve active tokens for published products. QR label image generation (60 × 80 mm PNGs and ZIP export) is handled CMS-side. The camera decoder's reader WASM is bundled and served with the web application.

Stock CSV endpoints are Payload collection endpoints: `/api/warehouse-stock/preview`, `/apply`, `/export`; their data schemas are in the shared contract. They are not oRPC `system` procedures. Payload Admin endpoints and Hono health/media routes also exist outside oRPC.

Contracts contain a mixture of specific schemas and legacy permissive outputs (`z.any`/unions); contract-first does not mean every response is strictly validated. Changed order submit/detail/cancel boundaries use `CustomerOrderDocumentSchema` (including optional `user.nationalCode` and `user.economicCode`); persistence shapes remain defined by CMS collections, with generated types.

Catalog has strict DTOs for bootstrap, browse and product through `@persianpart/contract/public-catalog`, separate from the commerce contract root. CMS owns the single policy compiler, parameterized derived-price/stock query, explain and mapping (including `glaze`, `thicknessMm`, and `COALESCE(NULLIF(p.full_name, ''), p.name)` search/sort). Its endpoint uses the existing active admins service identity and Local API reads preserve access control. Catalog reads it directly through Payload SDK with server-only credentials and ISR; preview stays inside the CMS manager session. Catalog and Web own their presentation independently and have no cross-links or direct build/runtime dependency. See [Catalog](public-catalog.md) for access/freshness details.

## Proforma PDF generation (A5 portrait)

Server-side proforma invoice generation produces an A5 portrait (`148×210mm`) PDF without browser/Chromium dependencies:

- **CMS Typst renderer (`apps/cms`):**
  - [`render-proforma.ts`](../../apps/cms/src/modules/proforma-pdf/render-proforma.ts) uses a singleton `@myriaddreamin/typst-ts-node-compiler` (`0.7.0`) `NodeCompiler` configured with static `Vazirmatn` TTF fonts (`apps/cms/public/fonts/Vazirmatn-Regular.ttf`, `Vazirmatn-Bold.ttf`, `Vazirmatn-ExtraBold.ttf`) and virtual shadow-mapped `persepolis-emblem.svg` and `persepolis-rosette.svg` (`apps/cms/public/assets/`). The sheet states that it is informational and has no legal value, so it carries no signature box; delivery address, SKU, tax codes and internal order notes are deliberately left out.
  - [`apps/cms/next.config.ts`](../../apps/cms/next.config.ts) lists `@myriaddreamin/typst-ts-node-compiler` in `serverExternalPackages` and traces `./public/fonts/*.ttf` and `./public/assets/*` via `outputFileTracingIncludes`.
  - The Typst layout enforces `paper: "a5", flipped: false`, RTL Persian typography, repeating table headers across pages (`table.header(repeat: true)`), non-breaking summary/signature blocks (`block(breakable: false)`), string-literal escaping (`#t("...")`) to prevent Typst markup injection, buyer `nationalCode`/`economicCode` fields, and `shouldAppendDimension` deduplication when `productName` already contains dimensions.
  - Payload endpoint `GET /api/orders/proforma-pdf?id=<orderId>` ([`_proforma.endpoint.ts`](../../apps/cms/src/collections/orders/_proforma.endpoint.ts)) restricts access to active admin/service roles (`superadmin`, `manager`, `support`, `service`), fetches the order at `depth: 2`, returns `409` for cancelled orders, and responds with `application/pdf`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.
- **Authenticated API proxy (`apps/api`):**
  - Hono route `GET /api/orders/:id/proforma.pdf` (`createProformaPdfHandler` in [`apps/api/src/server.ts`](../../apps/api/src/server.ts)) validates the bearer JWT and customer/admin status via `createContext` (`401`/`403`/`503`), verifies ownership with `findAndAuthorizeOrder` (`404` when missing or not owned), rejects cancelled orders (`409`), calls the CMS endpoint with `CMS_API_KEY` under a 10-second timeout (`DEFAULT_PROFORMA_UPSTREAM_TIMEOUT_MS = 10_000`), validates `%PDF-` magic bytes and `Content-Type`, and returns the PDF with sanitized `Content-Disposition: inline; filename="proforma-<orderNumber>.pdf"`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.
- **Cross-device web modal (`apps/web`):**
  - [`_use-proforma-pdf.ts`](../../apps/web/src/modules/orders/order-invoice-modal/_use-proforma-pdf.ts) and [`order-invoice-modal.tsx`](../../apps/web/src/modules/orders/order-invoice-modal/order-invoice-modal.tsx) fetch the PDF with bearer JWT (`20s` client timeout, `%PDF-` validation, per-order `Blob` URL cache) into an A5-proportioned preview (`max-w-[560px]`) that mirrors the PDF layout and is the print source on mobile and offline.
  - Actions adapt across devices: `downloadPdf()` uses `<a download>` on desktop/Android and opens the Blob URL on iOS (`resolveDownloadStrategy`); `sharePdf()` uses `navigator.canShare({ files })` + `navigator.share` on supporting mobile/PWA browsers; `printPdf()` prints via a hidden `iframe` on online desktop and falls back on mobile/standalone/offline/failure to HTML `window.print()` styled with `@page { size: A5 portrait; margin: 8mm; }` in [`globals.css`](../../apps/web/src/styles/globals.css).

## Transport and errors

Hono serves oRPC at `/api/rpc` and non-oRPC routes such as `/api/orders/:id/proforma.pdf` and `/api/media/*`. Context resolves bearer JWT and CMS account state; `requireAuth`/`requireAdmin` wrap selected procedures. Server-side `call` tests exercise procedures but do not by themselves prove socket, JWT or middleware integration.

Defined codes include `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INSUFFICIENT_STOCK`, `CANCELLATION_DEADLINE_EXPIRED`, `INVALID_STATUS_TRANSITION`; permission lookup failures can raise `SERVICE_UNAVAILABLE`. Exact error/data/status shape depends on each contract and handler. Do not promise a universal SKU/stock/quantity error payload or HTTP 400 for every custom code.

## Media

CMS stores media under its `media` directory and can return CDN URLs. API uses `MEDIA_DIR` when set and otherwise its CMS media path, with file delivery fallbacks. Current CMS upload MIME list is JPEG/PNG/WebP/AVIF; do not promise SVG acceptance based on a prior diagram. Delivery code sets long-lived immutable caching for media file responses; filename replacement/invalidation behavior must be considered operationally.

## Compose topology

[docker-compose.yml](../../docker-compose.yml) defines `migration`, `api`, `cms`, `catalog`, `web`, `cdn` on external `dokploy-network`. API, CMS and Catalog also share a project-scoped `backend` bridge. Server traffic uses aliases present only on that bridge: `persianpart-cms:5174` and `persianpart-api:5175`. It does **not** define a PostgreSQL service. A reachable external database and its provisioning are deployment prerequisites; the hostname used by a connection setting does not create a service.

Catalog is included in the main Compose file as a single Node standalone renderer on port 5176. It waits for CMS and calls `http://persianpart-cms:5174/api` through Payload SDK; it neither waits for nor calls API. CMS starts after migration; the commerce API independently waits for CMS. Dokploy Domains targets service `catalog`, port 5176; public JSON stays on Catalog with no-store/rate limiting (configure the existing proxy for `/api/catalog/browse`). No production deployment is implied.

Migration is a one-shot command and API/CMS depend on its success. The `migration` Compose service (`payload migrate`) is the only migration runner: the CMS PostgreSQL adapter has `push: false` and no `prodMigrations`, so CMS startup never changes the schema. This configuration is not proof of zero-downtime deployment: the baseline targets a fresh empty database. See the [runbook](../operations/runbook.md).

Shared volume mounts differ by service: API `/app/media`, CMS `/app/apps/cms/media`, CDN `/data:ro`. Normal ports are API 5175, CMS 5174, web/CDN container 80; local Vite defaults to 5173.

## Configuration names

- Database: `DATABASE_URL` takes precedence over `DATABASE_URI` in CMS.
- Service calls: `CMS_API_URL`/`PAYLOAD_URL`/`CMS_URL` and `CMS_API_KEY`; SDK resolver specifies precedence.
- Authentication: `PAYLOAD_SECRET`, `JWT_SECRET` and Kavenegar environment configuration.
- CMS result notifications: `KAVENEGAR_API_KEY` and `WEB_URL`; absent settings skip the notification with a sanitized log entry. The provider attempt, including response-body reading, is limited to five seconds.
- Media: `MEDIA_DIR`, `CDN_URL` and frontend build-time settings.
- Tests/seed: use explicit disposable DB settings and `DISABLE_SMS=true` for CMS notification hooks. OTP sending uses a separate Kavenegar helper; this flag must not be treated as proof that a test invoking OTP can never send SMS.

Never copy credentials or fallback values from repository configuration into documentation examples.
