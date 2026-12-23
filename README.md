# Ordex Intelligence

**Financial intelligence for installment portfolios** · Kavod Tech Solutions
Carlos Eduardo Delgado González · Full Stack Software Engineer

[Español](README.es.md) · [Architecture](docs/architecture.md) · [API contract](docs/openapi.json) · [Demo walkthrough](docs/demo-guide.md)

How much principal is still outstanding? Which portion is late? Which branches collected what was due this year? Ordex Intelligence answers these questions from a single ledger. Pick a branch and a business date to explore a portfolio of **700 interest-free contracts across five branches**, all synthetic.

![Live dashboard capture showing the portfolio, aging buckets and branch comparisons](apps/web/public/dashboard.png)

<details>
<summary>Dark theme</summary>

![Ordex Intelligence in dark mode](apps/web/public/dashboard-dark.png)

</details>

## Product status

The Spanish-language experience includes a landing page, a technical walkthrough and a read-only dashboard. Seven views cover the executive summary, trends, branches, customers, contracts, installments and payments. Filters survive reloads. The monthly chart includes a table alternative.

The financial HTTP API supports writes in isolated development. The optional hosted demo only accepts authenticated service reads. Hosting and DNS activation are pending.

## How a request reaches the ledger

```mermaid
flowchart LR
  Browser -->|Same-origin GET| Next[Next.js App Router]
  Next -->|Local network| API[NestJS]
  Next -.->|Hosted HTTPS| Proxy[Caddy]
  Proxy -.-> Reader[NestJS read service]
  API --> Prisma
  Reader --> Prisma
  Prisma --> Pg[(PostgreSQL)]
```

| Layer             | Technology                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Web               | Next.js 15, React 19, Tailwind CSS, Geist, shadcn/ui, Lucide, Recharts                      |
| Interaction       | TanStack Query and Table, React Hook Form, Zod                                              |
| Data              | NestJS 11, Prisma 6, PostgreSQL 17, OpenAPI                                                 |
| Build and testing | Node.js 22, pnpm workspaces, strict TypeScript, Docker Compose, Jest, Supertest, Playwright |

## Financial engine

A $1,000.00 contract split three ways produces $333.33, $333.33 and $333.34. Payments go to the oldest open installment first. One PostgreSQL transaction records the receipt, allocations, balances, audit event and idempotent response.

A transaction-scoped advisory lock serializes requests with the same key. A matching fingerprint returns the saved result. Different content returns HTTP 409. A row lock on the contract protects the remaining balance from concurrent collections. Reversals preserve allocations and change historical results only from their effective date.

```mermaid
erDiagram
  Branch ||--o{ Customer : registers
  Branch ||--o{ Financing : issues
  Customer ||--o{ Financing : signs
  Financing ||--|{ Installment : schedules
  Financing ||--o{ Payment : receives
  Payment ||--|{ PaymentAllocation : distributes
  Installment ||--o{ PaymentAllocation : receives
```

At the reference cutoff of 22 December 2026, USD 907,415.50 financed minus USD 527,859.53 collected equals **USD 379,555.97 outstanding**. The five aging buckets reconcile to that balance. USD 133,261.40 was overdue. [Data model](docs/database.md) · [Business rules](docs/business-rules.md)

## Run locally

Use a fresh clone with Node.js 22.23.3 and Docker Compose v2 with Linux containers. Reserve local ports 3100 and 4100 and a clean Docker project named ordex-bi. The setup script creates random credentials and refuses to overwrite an existing environment. Run the migration and seed on a new database only.

```sh
git clone https://github.com/carloG1287/ordex-intelligence.git
cd ordex-intelligence
node scripts/setup.mjs
docker compose -p ordex-bi build api
docker compose -p ordex-bi build web
docker compose -p ordex-bi up -d --wait postgres
docker compose -p ordex-bi run --rm --no-deps api pnpm exec prisma migrate deploy
docker compose -p ordex-bi run --rm --no-deps -e ALLOW_DEMO_SEED=yes api pnpm seed
docker compose -p ordex-bi up -d --wait api web
```

Open the [presentation](http://127.0.0.1:3100/), [dashboard](http://127.0.0.1:3100/dashboard), [technical walkthrough](http://127.0.0.1:3100/architecture) or [local status](http://127.0.0.1:3100/estado). Stop with `docker compose -p ordex-bi stop`. For later runs use `docker compose -p ordex-bi up -d --wait` and keep the original environment and volume.

## API and verification

Read the [REST guide](docs/api.md) or inspect [OpenAPI](docs/openapi.json). Try [a portfolio summary](http://127.0.0.1:4100/api/v1/dashboard/summary?asOfDate=2026-12-22) locally. Interactive Swagger is restricted to a separate development configuration.

With pnpm 10.28.2, run the following commands from the workspace root. The integration script requires a POSIX shell, OpenSSL and Docker. It only migrates an isolated temporary database.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm lint
pnpm typecheck
pnpm build
pnpm test
docker build --target tools -t ordex-bi-tools:5.1 -f infrastructure/docker/Dockerfile .
sh scripts/test-postgres.sh
```

The verified run passed **12 Node tests and 42 Jest tests**, including PostgreSQL concurrency, rollback and authenticated reads. Jest measured 95.69% line coverage for the API source. Chromium exercised the seven views, branch and date filters, loading and recovery, keyboard controls and themes. [Reproduction details](docs/testing.md) · [Hosting proposal](docs/deployment.md)

## Roadmap

Next milestones include audited operator workflows, individual access control, validated CSV ingestion and human-reviewed document processing. See the [public roadmap](ROADMAP.md) for scope and status.

© 2026 Kavod Tech Solutions. All rights reserved. Existing third-party notices apply to their respective components.
