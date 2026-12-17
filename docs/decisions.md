# Architecture decisions

## ADR-001: Keep the local demo deterministic

All integrations use seeded local data and a fixed development OTP. This makes the setup usable without secrets or a live ordering account. A production deployment must replace the OTP provider and review security settings.

## ADR-002: Use text state fields in the SQLite schema

The domain has finite role, event, meal, and cart states. SQLite enum support differs from PostgreSQL; persisted states remain text and are parsed/guarded by shared typed application logic. API inputs reject values outside the known state unions.

## ADR-003: Underfilled carts expire without charges

When a cart misses either minimum, it enters `EXPIRED_UNDERFILLED` and participant payment is not started. If payment fails after locking, the demo removes the failed participant and rechecks the minimum; it cancels the cart and refunds successful mock payments if the minimum no longer holds. Host-pays-gap is not enabled by default because it changes the host's financial obligation.

## ADR-004: Advisory prep signals create no student obligation

Pre-prep recommendations are sent to a restaurant portal only above a confidence threshold. They are advisory quantities and do not create an order or payment obligation.

## ADR-005: Greedy batch optimizer with small-case oracle

The optimizer sorts by lock time and greedily adds carts that satisfy restaurant, slot, drop zone, rider item/weight, and max-wait constraints. Runtime is O(n²). A brute-force partition oracle supports small test fixtures; it is not used on production-sized input.

## ADR-006: Metrics use explicit aggregate inputs

The dashboard calculations are pure functions over supplied aggregates. Missing inputs are zero in calculations and displayed as unavailable at the UI edge; no synthetic value is presented as a live business result.

## ADR-007: Production sessions require an explicit signing secret

Local development generates a random process-scoped signing key when `JWT_SECRET` is absent; sessions expire on server restart. Production token creation and verification fail closed unless `JWT_SECRET` is configured with at least 32 characters. Docker Compose requires an explicit value.

## ADR-008: API authorization is checked through the running application

The Playwright API matrix sends anonymous requests to every protected method and verifies role-restricted handlers with the seeded student, campus-admin, restaurant, and Ops accounts. Testing the mounted routes covers the shared auth wrapper and each route's role guard together.

## ADR-009: Keep process diagnostics separate from business KPIs

`/api/metrics` reports only process uptime and memory totals. `/api/v1/ops/metrics` remains the authenticated unit-economics dashboard, with its own campus and order data.

## ADR-010: Keep the MCP client stable within a server process

The mock adapter stores its local order lifecycle in memory. `getMcpClient()` therefore caches the adapter on `globalThis` in both development and production modes; rebuilding it per production call loses the order record between placement and tracking. A multi-process or serverless deployment must use a real external order-status source rather than rely on this process-local mock state.

## ADR-011: Isolate Playwright data from the development database

The E2E command creates a dedicated SQLite copy and force-resets only `e2e.db` before Playwright starts. This keeps test orders and signals repeatable without clearing or mutating the developer's regular database.
