# Office Drama Simulator

Multi-tenant employee entertainment and gamification SaaS: employees nominate colleagues for funny office awards, vote in time-boxed rounds, earn points, and compete on a leaderboard.

## Stack

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod, Socket.IO client.
- **Backend:** NestJS modular monolith, REST `/api/v1`, Socket.IO, JWT/RBAC.
- **Data:** PostgreSQL, Prisma ORM, Redis, BullMQ, transactional outbox.
- **Infra:** pnpm + Turborepo monorepo, Docker Compose, Nginx, GitHub Actions.

## Repository Layout

```text
apps/web/                 Next.js frontend
apps/api/                 NestJS API + Prisma
packages/shared-types/    Shared serializable enums/contracts
packages/eslint-config/   Shared ESLint configs
packages/typescript-config/ Shared strict TypeScript configs
docs/                     Architecture, database, API, security, roadmap, ADRs
infrastructure/           Nginx, Docker notes, scripts
docker-compose.yml        Local PostgreSQL, Redis, API, web
docker-compose.prod.yml   Production overlay with Nginx and internal DB/Redis
```

## Local Setup

Prerequisites: Node 22+, pnpm 10+, Docker.

```bash
cp .env.example .env
pnpm install
docker compose up -d postgres redis
pnpm prisma:generate
pnpm prisma:validate
pnpm dev
```

Set `DATABASE_URL` and `REDIS_URL` in `.env` before starting the API. Replace the example JWT/CSRF secrets in any shared or production environment.

## Verification Commands

```bash
pnpm lint
pnpm type-check
pnpm test
pnpm build
pnpm prisma:validate
```

Database-gated integration tests (requires PostgreSQL and Redis):

```bash
RUN_DATABASE_TESTS=true pnpm test:integration
```

Browser E2E tests (requires the Docker stack running and seeded):

```bash
pnpm --filter @office-drama/web exec playwright install chromium
docker compose up -d
pnpm --filter @office-drama/api prisma:deploy
docker compose exec -T api sh -c "DATABASE_URL='postgresql://office_drama:office_drama_dev_password@postgres:5432/office_drama?schema=public' npx tsx prisma/seed.ts"
pnpm --filter @office-drama/web test:e2e
```

Run Prisma migrations (development):

```bash
pnpm prisma:migrate
```

Docker checks:

```bash
docker compose config
docker compose up -d --build
docker compose ps
```

## API

- Base path: `/api/v1`
- Swagger UI: `/api/docs`
- Health: `/api/v1/health`

## Documentation

- [Project Overview](docs/PROJECT_OVERVIEW.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [API Specification](docs/API_SPECIFICATION.md)
- [Security](docs/SECURITY.md)
- [Docker Setup](docs/DOCKER_SETUP.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Architecture Decision Records](docs/ADR/)

## Product Decisions

- One award per voting round.
- One vote per eligible user per round.
- Nominations require approval; self-nomination is prohibited.
- Only finalized award winners earn points.
- Email/password authentication first; social OAuth and 2FA deferred.
- Every organization-scoped request validates active membership and role permissions server-side.

## Current Status

Phases 0–7 are implemented and code-verified: monorepo scaffold, strict TypeScript/ESLint shared configs, Docker Compose PostgreSQL/Redis with persistence and health checks, full Prisma schema and migration with tenant-safe constraints/triggers, seed fixtures, Pino structured logging, request IDs, consistent API envelopes, health/readiness checks, authentication/RBAC, organizations/memberships/departments, awards, voting rounds, nominations/moderation, transactional voting, results/finalization/leaderboards, outbox processing with retries/dead-letter, BullMQ queues/workers, notifications, Socket.IO realtime with membership-room auth, the Next.js dashboard with Playwright browser E2E tests, and production hardening (GitHub Actions CI with security scanning, Dependabot, k6 load tests, TLS-ready Nginx, backup/restore scripts, operations runbook, and ADRs).

Run the database migration, seed, and database-gated constraint suite when Docker/PostgreSQL is available:

```bash
docker compose up -d postgres redis
pnpm prisma:migrate
pnpm --filter @office-drama/api prisma:seed
RUN_DATABASE_TESTS=true pnpm --filter @office-drama/api test:integration
```

See the roadmap for Phase 2–7 deliverables.
