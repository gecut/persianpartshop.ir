# User Usage Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record each customer's last login and last activity in the CMS, and tie Umami analytics to the customer.

**Architecture:** The API reports activity to a new CMS endpoint, which writes two read-only user fields without an audit entry. The API already loads the user document on every authenticated request (`apps/api/src/rpc/context.ts`), so the stored `lastSeenAt` is the hourly throttle. The web app loads the self-hosted Umami script only when configured, identifies the logged-in customer, and sends four business events.

**Tech Stack:** Payload CMS 3 (Postgres, `node:test` via tsx), Hono + oRPC on Bun (`bun test`), React 19 + Vite (`bun test`).

**Spec:** `docs/superpowers/specs/2026-12-14-user-usage-tracking-design.md`

## Global Constraints

- Activity tracking never fails or delays a customer request: every API call to the CMS is fire-and-forget, errors logged and dropped.
- Activity writes never create `audit-logs` entries: the CMS update passes `context: { skipLogging: true }`.
- `lastSeenAt` is written at most once per user per hour (3 600 000 ms).
- Field labels: `lastLoginAt` «آخرین ورود», `lastSeenAt` «آخرین فعالیت». Both read-only in the admin.
- Umami is off unless both `VITE_UMAMI_URL` and `VITE_UMAMI_WEBSITE_ID` are set.
- Umami identify data: `{ name, phone, customerType }`, id = `String(user.id)`.
- Event names: `order-submitted`, `qr-scanned`, `offline-downloaded`, `supply-submitted`.
- AGENTS.md: commit steps run only when the user has asked for commits; never push.

## Review Focus

- CMS endpoint called by a customer token or anonymous request: must return 403 and write nothing. (Task 1 test.)
- `lastSeenAt` missing (new field, existing users) or an unparsable value: must count as "record now". (Task 2 test.)
- CMS down or slow during login: login must still succeed with no added wait. (Task 2 test.)
- Umami script slow or blocked by an ad blocker: identify and events must not throw, and identify must apply once the script loads. (Task 3 test.)
- Logout then login as another customer in the same tab: Umami must get the new identity. (Task 3 test.)

## Spec deviation

The spec named an in-memory `Map` throttle in `authedProcedure`. The live code uses `requireAuth` in `apps/api/src/rpc/base.ts` (`apps/api/src/orpc.ts` is unused), and the user document with `lastSeenAt` is already in `context.accountDocument`. Comparing against it removes the Map and survives restarts. Concurrent requests at the hour boundary may write a few times; accepted.

---

### Task 1: CMS fields, migration and activity endpoint

**Files:**
- Modify: `apps/cms/src/collections/users/users.collection.ts` (two fields in sidebar, `lastSeenAt` in `admin.defaultColumns`)
- Create: `apps/cms/src/migrations/20261214_120000_user_activity_fields.ts`
- Modify: `apps/cms/src/migrations/index.ts`
- Create: `apps/cms/src/endpoints/user-activity.endpoint.ts`
- Create: `apps/cms/src/endpoints/user-activity.endpoint.test.ts`
- Modify: `apps/cms/src/payload.config.ts` (append `userActivityEndpoint` to root `endpoints`)
- Modify: `apps/cms/package.json` (`test:unit` list gets the new test file)

**Interfaces:**
- Produces: `POST /api/user-activity`, body `{ userId: number, login?: boolean }`, header `Authorization: admins API-Key <key>`. Responses: `204` on write, `400` bad body, `403` when `getAdminUser(req.user)` is null or role not in `['service', 'manager', 'superadmin']` (same check as `catalogBrowseEndpoint`), `404` unknown user.
- Produces: `activityPatch(body: unknown, now: Date): { userId: number; data: { lastSeenAt: string; lastLoginAt?: string } } | null`.

- [ ] **Step 1: Write the failing test** in `user-activity.endpoint.test.ts`

```ts
const now = new Date('2026-12-14T10:00:00.000Z')
test('activityPatch sets lastSeenAt only for activity', () => {
  assert.deepEqual(activityPatch({ userId: 7 }, now), { userId: 7, data: { lastSeenAt: now.toISOString() } })
})
test('activityPatch sets both fields on login', () => {
  assert.deepEqual(activityPatch({ userId: 7, login: true }, now), { userId: 7, data: { lastSeenAt: now.toISOString(), lastLoginAt: now.toISOString() } })
})
test('activityPatch rejects bad bodies', () => {
  for (const body of [null, {}, { userId: 0 }, { userId: -1 }, { userId: '7' }, { userId: 1.5 }, { userId: 7, login: 'yes' }]) assert.equal(activityPatch(body, now), null)
})
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/cms && pnpm exec tsx --test src/endpoints/user-activity.endpoint.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `activityPatch` and `userActivityEndpoint` in `user-activity.endpoint.ts`**

Validate with zod (`z.object({ userId: z.number().int().positive(), login: z.boolean().optional() })`). Handler: auth check, parse JSON, `req.payload.update({ collection: 'users', id, data, context: { skipLogging: true }, overrideAccess: true, req })`; map Payload `NotFound` to 404.

- [ ] **Step 4: Add fields and migration**

Fields: `{ name: 'lastLoginAt', type: 'date', label: 'آخرین ورود', admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } }`, same for `lastSeenAt` «آخرین فعالیت». Migration `up`: `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_login_at" timestamp(3) with time zone, ADD COLUMN IF NOT EXISTS "last_seen_at" timestamp(3) with time zone;` `down` drops both. Register in `migrations/index.ts` in the existing style.

- [ ] **Step 5: Run CMS checks**

Run: `cd apps/cms && pnpm exec tsx --test src/endpoints/user-activity.endpoint.test.ts && npx tsc --noEmit -p . && pnpm test:unit`
Expected: all pass, TSC exit 0. `payload-types.ts` regenerates with `lastLoginAt`/`lastSeenAt` (dev server or `pnpm payload generate:types`).

- [ ] **Step 6: Endpoint smoke test on the local CMS** (`pnpm --filter @persianpart/cms dev`, port 5174, run `pnpm --filter @persianpart/cms migrate` first)

Run: `curl -s -o /dev/null -w '%{http_code}' -X POST localhost:5174/api/user-activity -H 'Content-Type: application/json' -d '{"userId":1}'`
Expected: `403`. With `-H "Authorization: admins API-Key $CMS_API_KEY"`: `204`; user 1 shows «آخرین فعالیت» in the admin; `audit-logs` has no new `user_update` row.

- [ ] **Step 7: Commit** (only if the user asked for commits)

`git add -- apps/cms/src/collections/users/users.collection.ts apps/cms/src/migrations apps/cms/src/endpoints/user-activity.endpoint.ts apps/cms/src/endpoints/user-activity.endpoint.test.ts apps/cms/src/payload.config.ts apps/cms/package.json apps/cms/src/payload-types.ts` then `feat(cms): record customer last login and activity`.

---

### Task 2: API reports login and activity

**Files:**
- Create: `apps/api/src/lib/user-activity.ts`
- Create: `apps/api/src/lib/user-activity.test.ts`
- Modify: `apps/api/src/rpc/base.ts` (`requireAuth`)
- Modify: `apps/api/src/routers/auth.ts` (`handleVerifyOtp`, after the token is generated)

**Interfaces:**
- Consumes: Task 1 endpoint.
- Produces: `shouldRecordSeen(lastSeenAt: string | null | undefined, now: number): boolean` — true when missing, unparsable, or `now - Date.parse(lastSeenAt) >= 3_600_000`.
- Produces: `recordUserActivity(userId: string | number, options?: { login?: boolean }): void` — fire-and-forget `fetch` to `${cmsUrl}/user-activity`, same URL and key resolution as `routers/activity-feed.ts`, `AbortSignal.timeout(5000)`, `.catch(error => console.error('[user-activity]', error))`.

- [ ] **Step 1: Write the failing tests** in `user-activity.test.ts`

```ts
const now = Date.parse('2026-12-14T10:00:00.000Z')
test('records when never seen or unparsable', () => {
  expect(shouldRecordSeen(undefined, now)).toBe(true)
  expect(shouldRecordSeen(null, now)).toBe(true)
  expect(shouldRecordSeen('not a date', now)).toBe(true)
})
test('records only after an hour', () => {
  expect(shouldRecordSeen('2026-12-14T09:00:01.000Z', now)).toBe(false)
  expect(shouldRecordSeen('2026-12-14T09:00:00.000Z', now)).toBe(true)
})
test('recordUserActivity returns at once and swallows CMS failure', async () => {
  const original = globalThis.fetch
  let body: unknown
  globalThis.fetch = (async (_url: string, init: RequestInit) => { body = JSON.parse(String(init.body)); throw new Error('down') }) as typeof fetch
  try {
    expect(recordUserActivity(7, { login: true })).toBeUndefined()
    await Bun.sleep(0)
    expect(body).toEqual({ userId: 7, login: true })
  } finally { globalThis.fetch = original }
})
```

- [ ] **Step 2: Run and see them fail**

Run: `cd apps/api && bun test src/lib/user-activity.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement both functions in `src/lib/user-activity.ts`**

`userId` is sent as `Number(userId)`.

- [ ] **Step 4: Wire the call sites**

`requireAuth`: after the auth checks, when `context.user.role === 'customer'` (or role absent) and `context.accountDocument` exists and `shouldRecordSeen(context.accountDocument.lastSeenAt, Date.now())`, call `recordUserActivity(context.user.id)`. Admin tokens never record. `handleVerifyOtp`: after `generateToken`, call `recordUserActivity(userDoc.id, { login: true })`.

- [ ] **Step 5: Run API checks**

Run: `cd apps/api && bun test && npx tsc --noEmit -p .`
Expected: all pass, TSC exit 0.

- [ ] **Step 6: Commit** (only if asked): `feat(api): report customer login and activity to the CMS`.

---

### Task 3: Umami in the web app

**Files:**
- Create: `apps/web/src/lib/analytics.ts`
- Create: `apps/web/src/lib/analytics.test.ts`
- Modify: `apps/web/src/vite-env.d.ts` (or the file declaring `ImportMetaEnv`): `VITE_UMAMI_URL?`, `VITE_UMAMI_WEBSITE_ID?`
- Modify: `apps/web/src/modules/auth/auth-store.ts`: add `customerType?: string` to `UserProfile`, set it in `verifyOtp` from `userData.customerType?.name`; add `subscribe(listener: (state: AuthState) => void): () => void` to `authStore` using the existing `listeners` set
- Modify: `apps/web/src/main.tsx`: call `loadAnalytics(import.meta.env)`, `identifyUser(authStore.getState().user)`, and `authStore.subscribe(state => identifyUser(state.user))`
- Modify (one `trackEvent` each, in the success path): `src/modules/orders/use-submit-order.ts` `onSuccess` → `order-submitted`; `src/modules/supply-requests/use-supply-submission.ts` `onSuccess` → `supply-submitted`; `src/modules/products/product-qr-scanner.tsx` `lookup` after a product resolves → `qr-scanned`; `src/modules/pwa/offline-package.ts` after `downloadOfflineData(...)` resolves → `offline-downloaded`
- Modify: `apps/web/Dockerfile` (two `ARG`/`ENV` pairs next to `VITE_OFFLINE_RECOVERY`), `.github/workflows/pipeline.yml` (two build args from `vars.VITE_UMAMI_URL`, `vars.VITE_UMAMI_WEBSITE_ID`, default empty)

**Interfaces:**
- Produces: `loadAnalytics(env: { VITE_UMAMI_URL?: string; VITE_UMAMI_WEBSITE_ID?: string }): void` — appends `<script defer src="${url}/script.js" data-website-id="${id}">` once; on `load` re-applies the last identity.
- Produces: `identifyUser(user: { id: string; name: string; phone: string; customerType?: string } | null): void` — stores the identity; calls `window.umami?.identify(user.id, { name, phone, customerType })` when the script is ready; `null` stores nothing and calls nothing.
- Produces: `type AnalyticsEvent = 'order-submitted' | 'qr-scanned' | 'offline-downloaded' | 'supply-submitted'` and `trackEvent(name: AnalyticsEvent): void` — `window.umami?.track(name)`, wrapped in try/catch.

- [ ] **Step 0: Check the Umami server** (needs the Umami URL from the user)

Run: `curl -s <UMAMI_URL>/script.js | grep -c identify`
Expected: `1` or more. If `0`, stop and tell the user the server needs upgrading before Task 3.

- [ ] **Step 1: Write the failing tests** in `analytics.test.ts` (stub `globalThis.window = { umami }` per test)

```ts
test('does nothing without the script', () => {
  globalThis.window = {} as never
  expect(() => { identifyUser(user); trackEvent('order-submitted') }).not.toThrow()
})
test('identifies with id and profile data', () => {
  const calls: unknown[] = []
  globalThis.window = { umami: { identify: (...a: unknown[]) => calls.push(a), track() {} } } as never
  identifyUser({ id: '7', name: 'علی', phone: '09120000000', customerType: 'مشتری عادی' })
  expect(calls).toEqual([['7', { name: 'علی', phone: '09120000000', customerType: 'مشتری عادی' }]])
})
test('switching account sends the new identity', () => { /* identify A then B: last call has B's id */ })
test('a throwing tracker never escapes', () => {
  globalThis.window = { umami: { identify() { throw new Error('x') }, track() { throw new Error('x') } } } as never
  expect(() => { identifyUser(user); trackEvent('qr-scanned') }).not.toThrow()
})
```

Export a test-only `applyPendingIdentity()` (called by the script's `load` handler) and test: identify while `window.umami` is missing, then set it and call `applyPendingIdentity()` → one identify call with that user.

- [ ] **Step 2: Run and see them fail**

Run: `cd apps/web && bun test src/lib/analytics.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `src/lib/analytics.ts`, then the auth-store, main and call-site edits listed above**

`lib/` must not import `modules/` (AGENTS.md §5.4); `main.tsx` does the wiring.

- [ ] **Step 4: Run web checks**

Run: `cd apps/web && bun test src && pnpm exec tsc --noEmit && pnpm build`
Expected: all pass; build succeeds. With the two env vars unset, `dist/index.html` and the bundle contain no Umami script tag at runtime (script is only added when both are set).

- [ ] **Step 5: Manual check against Umami** (env vars set in a local `.env`)

Log in, scan or submit something. Expected: in Umami → Sessions the session shows `name`, `phone`, `customerType`, and the event appears under Events.

- [ ] **Step 6: Commit** (only if asked): `feat(web): identify customers and track key actions in Umami`.

---

### Task 4: Whole-feature verification

- [ ] **Step 1:** Run `pnpm test:unit` at the repo root. Expected: all workspaces pass.
- [ ] **Step 2:** With local CMS, API and web running: log in as a customer. Expected: «آخرین ورود» and «آخرین فعالیت» update in the CMS; no new `audit-logs` row; a second request within the hour does not change `lastSeenAt`.
- [ ] **Step 3:** Run `pnpm --filter @persianpart/cms migrate:status` against the beta database copy (or a fresh local DB). Expected: `20261214_120000_user_activity_fields` listed as pending, then applied by `migrate` without errors. CMS-failure tolerance is covered by the Task 2 test; login itself needs the CMS, so it cannot be checked by stopping it.
