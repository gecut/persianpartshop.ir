# Filter & Sort Panel Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the filter/sort drawer in `apps/web` and `apps/catalog` a sort menu with price and stock options (each with an icon), a default order of name then quality grade, and inline sort and glaze pickers that no longer open off-screen.

**Architecture:** Sort values, labels, grade order, the default comparator and the visibility rule live once in `packages/contract/src/catalog.ts`. The three places that order products follow them: web offline (`_browse-offline.ts`), web online SQL (`apps/cms/src/endpoints/catalog-browse.endpoint.ts`) and public catalog SQL (`apps/cms/src/modules/catalog/catalog-query-sql.ts`). Each app builds its own UI: sort becomes an inline radio list of option cards, glaze becomes grouped inline chips, and the dimension dropdown stays but may flip.

**Tech Stack:** React 19, HeroUI v3, Tailwind v4, `@solar-icons/react`, Zod, Payload v3 + PostgreSQL raw SQL, bun test (web), node:test via tsx (cms, catalog, contract).

**Spec:** Decisions below, settled with the user on 2026-12-17 (grilling round 1, all recommendations accepted).

### Settled decisions (IMMUTABLE)

1. **Sort menu:** default, expensive, cheapest, most stock, least stock. `newest` and `oldest` leave the UI. They stay valid in the schemas, so old links and the CMS `presentation.sort` setting still parse.
2. **Default order:** base name (Persian alphabetical), then grade rank, then `fullName`, then `id`. Web online and offline must agree. The base name is the DB column `products.name`, which holds no grade, colour or size. `computeProductFullName` builds `full_name` from name, colour, glaze, dimension and thickness. On `CatalogRecord`, the API exposes the base name as `baseName`, while `record.name` holds the full name (`catalog-record.test.ts:129`).
3. **Grade order everywhere:** reorder `PRODUCT_GRADE_OPTIONS` to درجه ۱، ۲، ۳، ۴، CG3، گرید C، گرید D. The grade filter buttons and `compareFamilyOrder` follow it.
4. **Stock value:** the largest active exact-warehouse balance (`MAX`, as today). Products that are not sellable go last in both stock directions. Ties use the default order. "Sellable" reuses each surface's existing in-stock rule, with no new rule invented. Web uses `inventory > 0 AND (other OR inventory >= sqm_per_carton)`, the current `inStock` filter. Catalog uses `catalog_status = 'available'`.
5. **Visibility:** catalog shows stock sorts only when `stockMode === 'numeric'` and price sorts only when `showPrice`. Web hides stock sorts for a user with `hideExactStock` and in `supplyMode`, where exact stock is meaningless. The server treats a stock sort in either case as `default`.
6. **Popover fix:** sort and glaze render inline inside the drawer. Dimension stays a `Dropdown` with `shouldFlip` on.
7. **Item design:** each sort option is a card with a Solar icon, a title and a one-line hint. The selected card uses primary color and a check. Glaze uses multi-select chips grouped by family (مات / پولیش / ترانس / سایر). Catalog shows only facet glazes. Web shows all 14.
8. **Placement:** shared logic goes in `packages/contract`. UI is built per app. Both schemas and both CMS SQL builders learn `most_stock` and `least_stock`.

## Global Constraints

- RTL only: logical utilities (`ms-`, `pe-`, `start-`). Load `rtl-persian-ui` and `heroui-v3` before UI tasks.
- No new dependencies. Icons come from `@solar-icons/react`, which is already installed in both apps.
- `apps/web/src` rules (AGENTS.md §5.4): kebab-case files, one significant component per file, a component with 2+ parts gets a folder plus `_` parts, no barrels, and `components/` must not import `modules/`.
- Contract is the only place shapes are defined. Do not redeclare sort enums in apps.
- Persian copy uses ZWNJ: `مرتب‌سازی`, `گران‌ترین`, `ارزان‌ترین`, `بیشترین موجودی`, `کمترین موجودی`, `پیش‌فرض`.
- Commits follow the `git-commit` skill (Conventional Commits) and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Out-of-range page with a stock sort.** A stock sort must stay stable across pages, so the SQL ORDER BY ends in a unique key (`id`). Task 3 test: the generated ORDER BY ends with `p.id ASC`.
2. **Unknown or null grade.** Products with `grade = NULL` or a legacy value sort after D, never first. Task 1 test (`gradeRank(null) === Infinity`) and Task 3 test (SQL `CASE … ELSE 99`).
3. **A `hideExactStock` user opens a shared URL `?sort=most_stock`.** The UI shows the default as selected, the server orders by default, and nothing leaks. Task 3 test (endpoint forces default) and Task 5 test (sort selection falls back).
4. **Catalog admin set `presentation.sort = 'most_stock'` and then switched stock to `status`.** The page must still render with `default`, not error. Task 4 test.
5. **Offline vs online collation drift.** (Today both already sort by display name, so the order does not currently diverge.) Postgres orders `name` with the DB collation, while offline uses `Intl.Collator('fa')`. [ASSUMPTION] This was already true before; no test. Report it if it shows up in Task 6 manual check.

---

### Task 1: Contract — sort values, grade order, comparator, visibility

**Files:**
- Modify: `packages/contract/src/catalog.ts`
- Modify: `packages/contract/src/public-catalog.ts` (make `PublicCatalogSortSchema` reuse the new enum)
- Test: `packages/contract/src/catalog-sort.test.ts` (new; add it to the `test:unit` list in `apps/cms/package.json`, next to `public-catalog.test.ts`)

**Interfaces — Produces:**
- `PRODUCT_GRADE_OPTIONS` reordered: `grade_1, grade_2, grade_3, grade_4, cg3, grade_c, grade_d` (labels unchanged).
- `export function gradeRank(grade: string | null | undefined): number` (index in `PRODUCT_GRADE_OPTIONS`, `Infinity` when unknown). `compareFamilyOrder` uses it.
- `export const CATALOG_SORT_VALUES = ['default', 'expensive', 'cheapest', 'most_stock', 'least_stock', 'newest', 'oldest'] as const`
- `export const CatalogSortSchema = z.enum(CATALOG_SORT_VALUES)`; `export type CatalogSort`
- `export const CATALOG_SORT_OPTIONS` (`as const satisfies readonly { value: CatalogSort; label: string; hint: string }[]`) and `export type CatalogMenuSort = (typeof CATALOG_SORT_OPTIONS)[number]['value']`, with this menu order and copy:
  - `default`: «پیش‌فرض» / «الفبایی، سپس درجه کیفی»
  - `expensive`: «گران‌ترین» / «بیشترین قیمت هر متر مربع»
  - `cheapest`: «ارزان‌ترین» / «کمترین قیمت هر متر مربع»
  - `most_stock`: «بیشترین موجودی» / «کالاهای پرموجودی اول»
  - `least_stock`: «کمترین موجودی» / «کالاهای کم‌موجودی اول»
- `export function visibleCatalogSorts(opts: { showPrice: boolean; showStock: boolean }): typeof CATALOG_SORT_OPTIONS`
- `export function effectiveCatalogSort(sort: CatalogSort, opts: { showPrice: boolean; showStock: boolean }): CatalogSort` (returns `'default'` for a hidden price or stock sort, else `sort`)
- `export interface DefaultOrderKey { id: string | number; baseName: string; grade: string | null | undefined; fullName: string | null | undefined }`
- `export function compareCatalogDefault(a: DefaultOrderKey, b: DefaultOrderKey): number`: `baseName` via `localeCompare(…, 'fa')`, then `gradeRank`, then `fullName ?? ''`, then numeric `id`.
- `export function isSellableStock(p: { productType?: string | null; inventorySqm: number; sqmPerCarton?: number | null }): boolean`: `inventorySqm > 0 && (productType === 'other' || inventorySqm >= (sqmPerCarton ?? 0))`. This is exactly the web SQL `inStock` rule in `catalog-browse.endpoint.ts`, so online and offline agree.
- `CatalogBrowseInputSchema.sort` becomes `CatalogSortSchema.default('default')`. `PublicCatalogSortSchema = CatalogSortSchema`, imported from `./catalog` (check that no import cycle appears; if one does, move the enum into a new `packages/contract/src/catalog-sort.ts` and import it from both).

- [ ] **Step 1: Write the failing tests** in `catalog-sort.test.ts` (node:test + `assert`):
  - `PRODUCT_GRADE_OPTIONS order` → `deepEqual(values, ['grade_1','grade_2','grade_3','grade_4','cg3','grade_c','grade_d'])`
  - `gradeRank unknown is last` → `gradeRank(null) === Infinity`, `gradeRank('x') === Infinity`, `gradeRank('cg3') === 4`
  - `compareCatalogDefault orders base name then grade` → sorting `[{baseName:'ب',grade:'grade_1'},{baseName:'الف',grade:'grade_d'},{baseName:'الف',grade:'cg3'},{baseName:'الف',grade:'grade_2'}]` gives grades `['grade_2','cg3','grade_d','grade_1']`
  - `compareCatalogDefault falls back to fullName then id`
  - `visibleCatalogSorts hides stock and price` → `{showPrice:false, showStock:false}` gives `['default']`; `{true,true}` gives the 5 menu values in order; `newest`/`oldest` never appear
  - `effectiveCatalogSort` → `('most_stock', {showPrice:true, showStock:false}) === 'default'`; `('newest', …) === 'newest'`
  - `isSellableStock` → tile 2.4 sqm with carton 1.44 is true; tile 1.0 with carton 1.44 is false; other 0.5 is true; 0 is false
  - `schemas accept new and legacy sorts` → `CatalogBrowseInputSchema.parse({sort:'least_stock'})` and `PublicCatalogSortSchema.parse('oldest')` succeed
- [ ] **Step 2: Run** `pnpm --filter @persianpart/cms exec tsx --test ../../packages/contract/src/catalog-sort.test.ts`. Expected: FAIL (missing exports).
- [ ] **Step 3: Implement** the Produces list in `catalog.ts` and switch `public-catalog.ts`. To keep this commit green, add a stopgap at the three sort sites: `most_stock`/`least_stock` map to the current default order. The sites are the `_browse-offline.ts` switch and the order maps in `catalog-browse.endpoint.ts` and `catalog-query-sql.ts`. Tasks 2–4 replace the stopgaps.
- [ ] **Step 4: Run** the same command plus `../../packages/contract/src/public-catalog.test.ts`. Expected: PASS.
- [ ] **Step 5: Run** `pnpm test:unit` and each app's `tsc --noEmit`. The grade reorder reaches beyond the two tested files: catalog `_family-options-order.ts` and `format.ts`, api `catalog.ts`, and cms `_proforma.endpoint.ts`, `_product-summary.ts`, `_catalog-criteria.tsx` and `products.collection.ts`. Update only tests that asserted the old D-before-C order. Expected: all green.
- [ ] **Step 6: Commit** `feat(contract): add stock sorts, grade order and default catalog comparator`.

### Task 2: Web offline ordering

**Files:**
- Modify: `apps/web/src/modules/catalog/_browse-offline.ts`
- Modify: `apps/web/src/modules/catalog/product-filters.ts` (`SORT_OPTIONS` → re-export `CATALOG_SORT_VALUES`; `parseAsStringLiteral(CATALOG_SORT_VALUES)`)
- Test: `apps/web/src/modules/catalog/_browse-offline.test.ts`

**Interfaces — Consumes:** `compareCatalogDefault`, `isSellableStock`, `CatalogSort` (Task 1).

- [ ] **Step 1: Write failing tests** in `_browse-offline.test.ts`:
  - `default sorts by baseName then grade` → records with the same `baseName` (and different full `name`s) and grades `grade_d, cg3, grade_1` come out `grade_1, cg3, grade_d`
  - `most_stock puts unsellable last` → inventories `[5 (carton 1.44), 0, 50, 1.0 (carton 1.44)]` give `[50, 5, …unsellable in default order]`
  - `least_stock ascending among sellable, unsellable still last` → `[5, 50, …unsellable]`
- [ ] **Step 2: Run** `pnpm --filter @persianpart/web exec bun test src/modules/catalog/_browse-offline.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `browseOffline`: `default` uses `compareCatalogDefault({ id, baseName: record.baseName ?? record.name, grade, fullName })`. Do not use `record.name`, which holds the full name. Stock sorts compare `isSellableStock` (sellable first), then `inventorySqm` (desc for most, asc for least), then the default comparator. Price sorts keep their logic but break ties with the default comparator instead of `newest`.
- [ ] **Step 4: Run** the test. Expected: PASS. Also run `pnpm --filter @persianpart/web test:unit`. Expected: PASS (fix grade-order expectations in `product-filters.test.ts` / `catalog-family.test.ts` only if they asserted the old D-before-C order).
- [ ] **Step 5: Commit** `feat(web): order offline catalog by name, grade and stock`.

### Task 3: Web online SQL (CMS `catalog-browse` endpoint) + API guard

**Files:**
- Create: `apps/cms/src/modules/catalog/grade-order-sql.ts`
- Modify: `apps/cms/src/endpoints/catalog-browse.endpoint.ts`
- Modify: `apps/api/src/routers/catalog-sync.ts` (`browse` handler)
- Test: `apps/cms/src/endpoints/catalog-browse.endpoint.test.ts`, `apps/api/src/routers/catalog-sync.test.ts` (create it if missing; follow the nearest existing api router test pattern)

**Interfaces — Produces:** `export function gradeRankSql(column: string): string`, which returns `CASE <column>::text WHEN 'grade_1' THEN 0 … WHEN 'grade_d' THEN 6 ELSE 99 END`, generated from `PRODUCT_GRADE_OPTIONS` (values are constants, so no params). Task 4 uses it.

- [ ] **Step 1: Write failing tests** (`catalog-browse.endpoint.test.ts`):
  - `default order is name, grade, display name, id` → `catalogBrowseQuery({...base, sort:'default'}).text` contains `ORDER BY p.name ASC, p.grade_rank ASC, p.display_name ASC, p.id ASC`
  - `most_stock orders sellable first then quantity desc` → text contains `p.sellable DESC, p.stock DESC` and ends its ORDER BY with `p.id ASC`
  - `least_stock orders quantity asc` → `p.sellable DESC, p.stock ASC`
  - `gradeRankSql covers every grade, unknown last` → contains `'cg3' THEN 4` and `ELSE 99`
- [ ] **Step 2: Run** `pnpm --filter @persianpart/cms exec tsx --test src/endpoints/catalog-browse.endpoint.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The `matching` CTE adds these columns:
  - `p.name AS name` (raw base name; today the CTE aliases the display name as `name`, so rename that one to `display_name`)
  - `${gradeRankSql('p.grade')} AS grade_rank`
  - `stock`: `COALESCE((SELECT MAX(s.inventory_sqm) FROM warehouse_stock s JOIN warehouses w ON w.id=s.warehouse_id WHERE s.product_id=p.id AND s.is_active AND w.is_active AND w.stock_mode='exact'),0)`
  - `sellable`: the same expression as the existing `inStock` condition applied to `stock`

  Build the order map with `default = 'p.name ASC, p.grade_rank ASC, p.display_name ASC, p.id ASC'`. Price and stock sorts append that default as the tiebreak.
- [ ] **Step 4: API guard tests (failing first):** the CMS request body carries `sort:'default'` in two cases: a `hideExactStock` user calling `browse` with `sort:'most_stock'`, and any user calling with `supplyMode:true, sort:'least_stock'`. Implement with `effectiveCatalogSort(input.sort, { showPrice: true, showStock: !scope.permissions.hideExactStock && !input.supplyMode })` before the `fetch`.
- [ ] **Step 5: Run** `pnpm --filter @persianpart/cms test:unit` and `pnpm --filter @persianpart/api test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(cms): sort web catalog browse by grade and stock`. The API guard can be its own commit: `fix(api): ignore stock sort for users with hidden stock`.

### Task 4: Public catalog SQL + service rules

**Files:**
- Modify: `apps/cms/src/modules/catalog/catalog-query-sql.ts`
- Modify: `apps/cms/src/modules/catalog/catalog-service.ts` (`browse`, `config`)
- Modify: `apps/cms/src/globals/components/_catalog-presentation.tsx` (admin default-sort select lists `CATALOG_SORT_OPTIONS`, keeping `newest`/`oldest` choices). Settings live in a `json` field validated by the contract zod schema, so no DB migration is needed.
- Test: `apps/cms/src/modules/catalog/catalog-query-sql.test.ts`, the existing `catalog-service` test if present (else add cases to `catalog-query-sql.test.ts` for the SQL part only, and a new `catalog-service.test.ts` for the rule)

**Interfaces — Consumes:** `gradeRankSql` (Task 3); `effectiveCatalogSort`, `CatalogSort` (Task 1).

- [ ] **Step 1: Write failing tests:**
  - `default sort uses name, grade, display name, id` → the SQL contains `p.name ASC, ${gradeRankSql('p.grade')} ASC, COALESCE(NULLIF(p.full_name, ''), p.name) ASC, p.id ASC`
  - `most_stock puts available first` → contains `(p.catalog_status = 'available') DESC, p.catalog_quantity DESC`
  - `least_stock` → `… DESC, p.catalog_quantity ASC`
  - service: a visitor `sort:'most_stock'` with `stock.mode !== 'numeric'` returns 400 (same rule as price sorts today)
  - service: admin `presentation.sort = 'most_stock'` with `stock.mode = 'status'` browses with `sort:'default'` and `config.sort === 'default'`
- [ ] **Step 2: Run** `pnpm --filter @persianpart/cms exec tsx --test src/modules/catalog/catalog-query-sql.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the sort map entries (the default as tiebreak for every non-default sort). In `browse`, extend the existing 400 guard with stock sorts when `settings.stock.mode !== 'numeric'`. In `config()`, emit `sort: effectiveCatalogSort(settings.presentation.sort, { showPrice, showStock: stock.mode === 'numeric' })`.
- [ ] **Step 4: Run** `pnpm --filter @persianpart/cms test:unit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(cms): add stock sorts and grade-aware default to public catalog`.

### Task 5: Web drawer UI

**Files:**
- Delete: `apps/web/src/modules/products/filter-drawer/_sort-filter.tsx`, `_glaze-filter.tsx`
- Create: `apps/web/src/modules/products/filter-drawer/_sort-options.tsx` (inline radio list; sub-component `SortOptionCard` stays in the same file unless it grows, else a `sort-options/` folder per §5.4)
- Create: `apps/web/src/modules/products/filter-drawer/_glaze-chips.tsx`
- Create: `apps/web/src/modules/products/filter-drawer/_sort-icons.ts` (`Record<CatalogMenuSort, Icon>`, where `Icon` is the component type of a Solar icon)
- Modify: `filter-drawer.tsx` (drop `isSortOpen` and `isGlazeOpen` state; read `user.hideExactStock` from the auth store the way `product-list.view.tsx:63` does; `showStock = !user?.hideExactStock && !supplyMode`, `showPrice = true`)
- Modify: `_dimension-select.tsx` (`shouldFlip` on, `placement="bottom"` kept as the preference)
- Modify: `packages/contract/src/catalog.ts`: add `export const PRODUCT_GLAZE_GROUPS: readonly { label: string; values: readonly ProductGlaze[] }[]`, with groups مات (`matte*`), پولیش (`polish*`, `semi_polish`, `super_polish`, `nano_polish`), ترانس (`trans*`) and سایر (`silky`, `leather`, `glossy`). Test in `catalog-sort.test.ts`: the union of all groups equals `PRODUCT_GLAZE_VALUES` with no duplicates.
- Test: `apps/web/src/modules/products/filter-drawer/_sort-options.test.ts` (pure helper only)

**Icons** (`@solar-icons/react`, already verified to exist): `default` → `SortVerticalIcon`, `expensive` → `GraphUpIcon`, `cheapest` → `GraphDownIcon`, `most_stock` → `ArchiveUpMinimalisticIcon`, `least_stock` → `ArchiveDownMinimalisticIcon`.

**Interfaces — Consumes:** `visibleCatalogSorts`, `CATALOG_SORT_OPTIONS`, `PRODUCT_GLAZE_GROUPS` (Task 1 / this task).
**Produces:** `export function selectedSortFor(sort: CatalogSort, opts: { showPrice: boolean; showStock: boolean }): CatalogSort` in `_sort-options.tsx`'s helper (or `_sort-selection.ts`). It returns `effectiveCatalogSort` but also maps `newest`/`oldest` to `default` for display.

- [ ] **Step 1: Failing test** `selectedSortFor('most_stock', {showPrice:true, showStock:false}) === 'default'` and `selectedSortFor('newest', …) === 'default'`.
- [ ] **Step 2: Run** `pnpm --filter @persianpart/web exec bun test src/modules/products/filter-drawer`. Expected: FAIL, then implement, then PASS.
- [ ] **Step 3: Build `SortOptions`** with HeroUI v3 `RadioGroup`. Confirm the compound API through the `heroui-react` MCP first; if it does not fit card styling, use `role="radiogroup"` buttons with `aria-checked`. Each card shows: icon in a tinted square (`size-9 rounded-xl bg-primary/10 text-primary`), title (`text-xs font-bold`), hint (`text-xs text-muted`), and a check on the end side when selected (`bg-primary/15 ring-1 ring-primary`). Two-column grid on `sm`, one column below. Dispatch `{type:'sortBy', sort}` on select.
- [ ] **Step 4: Build `GlazeChips`**: one labeled row per group, `flex flex-wrap gap-1.5`, toggle chips (`aria-pressed`), check icon when selected, dispatching `selectedGlazes`. Header keeps `SparklesIcon` + «نوع لعاب» and shows a «پاک کردن» text button when any glaze is selected.
- [ ] **Step 5: Verify** `pnpm --filter @persianpart/web exec tsc --noEmit` and `pnpm --filter @persianpart/web build`. Expected: both succeed. Then preview the products page (`.claude/launch.json` web config) at 375×812: open the drawer, scroll to glaze, and confirm no popover opens. Check that the stock options disappear for a `hideExactStock` test user and that RTL alignment is correct. Take a screenshot as proof.
- [ ] **Step 6: Commit** `feat(web): inline sort cards with icons and grouped glaze chips`.

### Task 6: Catalog drawer UI

**Files:**
- Modify: `apps/catalog/src/modules/catalog/_catalog-filter-drawer.tsx` (replace the sort `FilterSelect` and the glaze `FilterSelect`; move glaze out of «فیلترهای بیشتر» next to grades)
- Create: `apps/catalog/src/modules/catalog/_sort-options.tsx`, `_glaze-chips.tsx`, `_sort-icons.ts` (`Record<CatalogMenuSort, Icon>`) (same design and icons as Task 5, catalog-local)
- Modify: `apps/catalog/src/modules/catalog/_filter-select.tsx` (`shouldFlip` on)
- Modify: `apps/catalog/src/lib/format.ts`: drop `sortGlazeValues` if the chip groups replace its only use (check with grep first)
- Test: `apps/catalog/src/lib/catalog-search.test.ts`: `?sort=least_stock` parses; `?sort=newest` still parses

**Interfaces — Consumes:** `visibleCatalogSorts({ showPrice: config.showPrice, showStock: config.stockMode === 'numeric' })`, `PRODUCT_GLAZE_GROUPS` filtered to `facets.glazes` (groups with no facet value are hidden), `setCatalogSearch`.

- [ ] **Step 1: Failing parse test**, run `pnpm --filter @persianpart/catalog test`, implement any `catalog-search.ts` change needed, PASS.
- [ ] **Step 2: Build the components** as in Task 5 (Solar icons, inline, RTL). Selected sort = `input.sort ?? config.sort`, mapped through the same newest/oldest → default display rule (inline it here; do not import from web).
- [ ] **Step 3: Verify** `pnpm --filter @persianpart/catalog exec tsc --noEmit` and `pnpm --filter @persianpart/catalog build`. Expected: success. Then preview at 375×812 with stock mode `numeric` and `status`, and with price on and off. Confirm the option sets match decision 5. Screenshot.
- [ ] **Step 4: Commit** `feat(catalog): inline sort cards and grouped glaze chips`.

### Task 7: Whole-branch verification

- [ ] Run `pnpm test:unit`. Expected: all workspaces pass.
- [ ] Check the web online order against offline for one category in preview (toggle network offline in devtools). If the two orders differ only by Persian collation, record it under Review Focus 5 in the PR body; do not fix it here.
- [ ] Hand off to `nexload-cto-review` / `superpowers:requesting-code-review`.
