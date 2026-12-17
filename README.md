# Swiggy Campus Share

A local-first campus ordering demo for hostel meal signals, shared carts, transparent fee splits, reward points, kitchen advisories, and rider batching. All integrations use seeded mock data by default and run without external API keys.

## Quick start

### Windows on D:

The checked-in Windows bootstrap keeps Node.js, pnpm, package stores, temporary files, and Playwright browsers inside the D: project directory. In PowerShell from `D:\Swiggy Campus Share`, run:

```powershell
.\scripts\bootstrap-d.ps1
.\scripts\pnpm-d.cmd install
.\scripts\pnpm-d.cmd db:setup
.\scripts\pnpm-d.cmd dev
```

Use the same `.\scripts\pnpm-d.cmd` launcher for lint, typecheck, tests, builds, `e2e:install` / `e2e`, and `audit:lighthouse`. The mobile Lighthouse audit runs against the production build and requires performance and accessibility scores of at least 90 on both landing and home. Reports are saved under `.tmp`. The bootstrap downloads the official Node.js 22.24.0 Windows x64 archive and verifies its SHA-256 before extracting it under `.tools` on D:. `.tools`, `.pnpm-store`, `.npm-cache`, and `.tmp` are local ignored directories.

The E2E command resets its dedicated `packages/db/prisma/e2e.db` database and leaves the development `dev.db` untouched.

### Other environments:

Requires Node.js 20.10+ and pnpm 9.15.4. Run the standard commands from the repository root:

```sh
pnpm install
pnpm db:setup
pnpm dev
```

For browser tests, run `pnpm e2e:install` once and then `pnpm e2e`. Playwright stores browsers under `.playwright-browsers` in the workspace.

Open `http://localhost:3000`. For the local demo, OTP is `123456`; use a campus email ending in `iitb.ac.in` or `vit.ac.in`. Seeded role accounts include `student1@iitb.ac.in`, `admin@iitb.ac.in`, `partner@iitb.ac.in`, and `ops@iitb.ac.in`. Copy `.env.example` to `.env` only when changing defaults. Docker runs in production mode and requires a random `JWT_SECRET` of at least 32 characters; the optional Postgres profile also requires `POSTGRES_PASSWORD` in `.env`. On Windows at D:, run `.\scripts\pnpm-d.cmd db:reset` to recreate and reseed SQLite; elsewhere run `pnpm db:reset`.

## Workspace map

```text
apps/web       Next.js App Router, user interface, API and SSE
packages/core  Pure cart, fee, reward, forecast, batching and metric logic
packages/mcp   Typed MCP tools, deterministic mock, configurable JSON-RPC client
packages/db    Prisma schema, SQLite setup, seed data and client
docs           Architecture choices, metrics, privacy, runbook and quality reports
```

```mermaid
flowchart LR
  Browser --> Web[Next.js UI]
  Web --> API[REST API and SSE]
  API --> Core[Pure business rules]
  API --> MCP[Swiggy MCP adapter]
  API --> DB[(Prisma SQLite)]
  MCP --> Mock[Seeded local mock]
  Jobs[In-process JobRunner] --> Core
  Jobs --> DB
```

## Quality commands

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
pnpm build
```

`packages/core` has Vitest and fast-check coverage gates. Playwright covers the shared-cart golden path, underfilled expiry, and an authorization matrix for every protected API method. CI runs database setup, all quality gates, the end-to-end suite, and the production build.

Mobile Lighthouse method, measured scores, and limits are recorded in [docs/performance-a11y.md](docs/performance-a11y.md). Business KPI definitions are in [docs/metrics.md](docs/metrics.md); the mock-to-real adapter boundary is in [docs/mcp-integration.md](docs/mcp-integration.md).

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | SQLite URL; use `postgresql://...` with the Postgres schema/configuration for deployment |
| `JWT_SECRET` | generated per server process in local development | Set a random value of at least 32 characters for production and Docker |
| `SWIGGY_MCP_MODE` | `mock` | Select `mock` or configured `real` MCP transport |
| `SWIGGY_MCP_ENDPOINT` | empty | MCP JSON-RPC endpoint supplied by the integrator |
| `SWIGGY_MCP_TOOL_*` | empty | Real tool names supplied by the integrator; no endpoint or tool naming is invented |
| `SWIGGY_MCP_TIMEOUT_MS` | `4000` | MCP timeout |
| `LLM_API_KEY` | empty | Optional future LLM provider; deterministic rule-based parsing is the default |
| `MAPS_API_KEY` | empty | Optional maps integration; haversine is used locally |

The demo OTP is fixed at `123456`. Do not use the local JWT or OTP defaults in a deployed environment.

## Deployment and data

SQLite is the default development database. The Prisma models use portable scalar, JSON, and relation fields. For PostgreSQL, use the PostgreSQL datasource schema and set `DATABASE_URL`; see [the runbook](docs/runbook.md). Docker Compose starts the app on SQLite by default and offers an opt-in PostgreSQL service profile.

Product metrics and their denominator choices are documented in [docs/metrics.md](docs/metrics.md). Swiggy MCP integration swap points are documented in [docs/mcp-integration.md](docs/mcp-integration.md). Product choices made to resolve ambiguous requirements are in [docs/decisions.md](docs/decisions.md).



