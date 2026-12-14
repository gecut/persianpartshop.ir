# User usage tracking — design

Date: 2026-12-14 · Size: small change · Status: awaiting approval

## Intent

The owner wants to see which customers actually use the new app and how, without
slowing the app or adding upkeep. Two views:

1. In the CMS users list: who is active and who has gone quiet.
2. In Umami (self-hosted on the owner's server): what each customer does in the app.

## Goals

- `lastLoginAt` and `lastSeenAt` per customer, visible and sortable in the CMS users list.
- Umami page views tied to the customer (id, name, phone, customer type) plus a few
  business events.

## Non-goals

- No custom events table, dashboards or reports in our own code (Umami covers this).
- No tracking of offline usage.
- No change to the Telegram reporter (`umami-stats`) in this work.

## Anti-goals

- Activity tracking must never fail or slow a customer request.
- Activity writes must not flood `audit-logs` with `user_update` entries.

## Constraints

- Umami is self-hosted, so sending name and phone stays on the owner's infrastructure.
- [ASSUMPTION] The Umami server supports `umami.identify(id, data)` (v2.x recent or v3).
  The builder checks the server version first.
- API runs one replica (`docker-compose.yml`), so an in-memory throttle is enough.
- The users `afterChange` hook writes an audit entry on every update unless
  `context.skipLogging` is set; the API's Payload SDK (REST) cannot set that context.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| A | Umami only | No backend work; ad blockers drop data; no "last activity" in the CMS. |
| **B (picked)** | Umami + `lastLoginAt`/`lastSeenAt` in CMS | Accurate server-side activity where users are managed; one small migration and at most one write per user per hour. |
| C | Own events table in Postgres | Rejected: duplicates Umami, ongoing upkeep. |

The owner picked B.

## Design

### CMS (`apps/cms`)

- Users collection: two read-only `date` fields in the sidebar, `lastLoginAt` and
  `lastSeenAt` (labels «آخرین ورود», «آخرین فعالیت»). Add `lastSeenAt` to `defaultColumns`.
- Migration adds both nullable columns.
- Custom endpoint on users, for example `POST /api/users/:id/activity` with body
  `{ login?: boolean }`. It allows only the API's service admin, and updates through the
  local API with `context: { skipLogging: true }`, so no audit entry is written.
  Builder's call: endpoint name and shape.

### API (`apps/api`)

- `verifyOtp` success: call the endpoint with `login: true` (sets both fields).
- `authedProcedure`: after auth, call the endpoint without awaiting, at most once per
  user per hour (in-memory `Map<userId, lastWrite>`). Errors are logged and ignored.

### Web (`apps/web`)

- Load the Umami script from `VITE_UMAMI_URL` with `VITE_UMAMI_WEBSITE_ID`; skip entirely
  when unset (dev, tests).
- After auth is known (login and each app load): `umami.identify(String(user.id), { name,
  phone, customerType })`.
- Track events: order submitted, QR scanned, offline package downloaded, supply request
  submitted. Builder's call: event names and exact call sites.
- Pipeline and Dockerfile: pass the two new build args.

## Left to the builder

- Endpoint path, auth check details and tests.
- Umami event names and where each `track` call goes.
- Whether the throttle also skips writes when the stored value is under an hour old.
