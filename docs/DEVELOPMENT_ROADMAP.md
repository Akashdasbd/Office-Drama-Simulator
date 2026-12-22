# Development Roadmap

## Delivery Principles

- Build incrementally, one phase at a time.
- Inspect existing code before editing; never overwrite working code without justification.
- Keep strict TypeScript and avoid `any`.
- Keep business logic in application/domain layers, not controllers.
- Enforce invariants in the database as well as services.
- Add tests beside critical features and verify lint, type-check, and tests after each phase.
- Document decisions in ADRs and update docs as implementation evolves.

## Phase 0 — Repository Foundation

**Deliverables**
- pnpm/Turborepo monorepo layout.
- Next.js and NestJS application shells.
- Shared types, ESLint config, TypeScript config packages.
- Root docs, ADRs, environment template, README.
- Docker Compose for PostgreSQL and Redis; early API/web service definitions.
- Prisma schema baseline, seed script, environment validation, health endpoint.

**Acceptance**
- Clean install and baseline `lint`, `type-check`, `test`, `build`.
- Prisma validates and generates.
- Compose config is valid and database/Redis services have health checks and persistence.

**Status:** Complete for the code scaffold in this session. `lint`, `type-check`, unit tests, API integration tests, builds, Prisma validation/generation, and Compose configuration validation pass. PostgreSQL/Redis containers were not started because the Docker daemon was unavailable on the local machine; run `docker compose up -d postgres redis` and `pnpm prisma:migrate` when Docker is running.

## Phase 1 — Platform Foundation and Data Model

**Deliverables**
- Complete Prisma schema and migrations for all required entities.
- Database constraints/indexes for tenancy, uniqueness, vote/nomination integrity, points, and outbox.
- Structured logging, request IDs, exception filter, response envelope, Swagger setup.
- Domain event/outbox foundation.
- Test database and migration/seed commands.

**Acceptance**
- Migrations apply on a clean database.
- Constraint tests demonstrate rejection of duplicate emails, slugs, memberships, nominations, votes, self-nominations/votes, invalid windows/points where enforced.
- Seed data creates realistic development fixtures.

**Status:** Implemented and code-verified. The full Prisma schema, Phase 1 migration (including composite tenant foreign keys, checks, and triggers), seed fixtures, Pino logging, request IDs, error envelope, response envelope, health/readiness endpoints, and outbox enqueue primitive are complete. Run migration/seed and the database-gated suite when a PostgreSQL instance is available:

```bash
docker compose up -d postgres redis
pnpm prisma:migrate
pnpm --filter @office-drama/api prisma:seed
RUN_DATABASE_TESTS=true pnpm --filter @office-drama/api test:integration
```

The local machine did not have a running Docker engine or usable PostgreSQL server, so migration application against a live database remains to be verified in CI or locally with Docker running.

## Phase 2 — Auth, Users, Organizations, Memberships, RBAC

**Deliverables**
- Auth flows including verification, reset, logout, token rotation/reuse detection.
- Argon2id hashing, secure cookies, CSRF, CORS, Helmet, rate limits.
- User profile and safe serializers.
- Organization creation/list/get/update.
- Membership lifecycle, departments, roles, permission matrix, guards.
- Audit logging for privileged actions.
- Unit and integration tests for auth/RBAC/tenant isolation.

**Acceptance**
- All auth tests pass, including failure paths.
- Multi-org users cannot access unauthorized tenants.
- Each role's allowed and forbidden actions are tested.
- No sensitive fields leak in responses.

**Status:** Implemented and code-verified. Argon2id hashing, JWT access tokens with rotating refresh sessions, reuse detection, verification/reset tokens, secure cookies with CSRF token, global CSRF and rate-limit guards, RBAC permission matrix and guards, organization creation/list/get/update, membership lifecycle with ownership transfer, departments, and audit logging are complete. The database-gated auth/RBAC integration suite is ready and runs when `RUN_DATABASE_TESTS=true` with a PostgreSQL instance.

## Phase 3 — Awards, Rounds, Nominations

**Deliverables**
- Award CRUD and validation.
- Voting round lifecycle and state transitions.
- Nomination submission and moderation.
- Pagination/search and safe employee summaries.
- Domain events and audit records for transitions.
- Tests for validation, duplicates, self-nomination, approvals, tenant isolation.

**Acceptance**
- One award per round and timestamp invariants enforced.
- Only approved nominations can proceed to voting.
- Cross-tenant and invalid-role attempts fail safely.

**Status:** Implemented and code-verified. Award CRUD, voting round lifecycle with state-machine transitions, nomination submission/moderation/withdrawal, domain events, and audit records are complete. The database-gated integration suite covers award permissions, invalid timing, the full nomination→moderation→voting→finalization flow, self-vote rejection, duplicate nominations, and cross-tenant isolation.

## Phase 4 — Voting Engine and Results

**Deliverables**
- Transactional vote submission with concurrency protection.
- Duplicate/self-vote/deadline/membership/nomination checks.
- Tally calculation, ties, finalized winner snapshots.
- Idempotent winner point transactions.
- Audit history and outbox events.
- Integration/concurrency tests.

**Acceptance**
- Concurrent vote requests produce one persisted vote.
- Ties are finalized correctly with one result row per winner.
- Finalization and point awards are idempotent.
- Finalized data is immutable.

**Status:** Implemented and code-verified. Transactional vote casting with duplicate/self-vote/window checks, round finalization with tallies and tie handling, idempotent winner point transactions, leaderboard reads, audit records, and outbox events are complete. Database-gated tests cover the full voting flow and leaderboard points.

## Phase 5 — Outbox, Redis, BullMQ, Notifications, Realtime

**Deliverables**
- Outbox processor with claiming, retries, dead-letter, idempotent handlers.
- Redis leaderboard cache and rate-limit integration.
- BullMQ queues for notifications, email, voting deadlines, leaderboard recalculation, cleanup.
- Notification API and read state.
- Socket.IO gateway with JWT/membership room authorization.
- Tests for outbox reliability, idempotency, notifications, and socket isolation.

**Acceptance**
- Events survive failures and are retried safely.
- Duplicate processing does not duplicate points or notifications.
- Socket clients cannot join unauthorized rooms or receive private data.

**Status:** Implemented and code-verified. Outbox processor with claiming/retries/backoff/dead-letter, BullMQ queues and workers (notifications, email, leaderboard), voting-deadline and cleanup schedulers, Redis leaderboard cache, notification API with read state, and a Socket.IO gateway with JWT auth plus membership-room authorization are complete. Unit tests cover outbox dispatch/failure/dead-letter and notification service behaviors.

## Phase 6 — Frontend Dashboard

**Deliverables**
- Playful professional design system matching mockups.
- Landing, login, registration pages.
- Organization-aware app shell and navigation.
- Dashboard widgets.
- Employees, departments, awards, nominations, voting, leaderboard, notifications, settings, admin pages.
- TanStack Query server state, forms with React Hook Form/Zod, socket integration.
- Loading/empty/error/success states, responsive layout, accessibility.
- Component and Playwright tests.

**Acceptance**
- Core user journey works end-to-end in browser tests.
- Role-aware UI does not replace backend authorization.
- Responsive and accessible checks pass.

**Status:** Implemented and code-verified. The Next.js dashboard includes landing, login, register, forgot-password, reset-password, verify-email, organizations list/create, and org-scoped pages for dashboard, awards, rounds (with create + detail workflow for nominations/moderation/voting/finalization/results), nominations overview, leaderboard, employees, departments, notifications, and settings. Shared UI primitives, TanStack Query server state, React Hook Form + Zod validation, persisted auth store, API client with token sync, socket connection with org-room join and realtime `notification:new` listener, auth guard with redirect, and loading/empty/error states are in place. The web app builds cleanly and all routes return 200 from the container. Component tests cover the UI primitives; Playwright browser E2E tests (11 tests in `apps/web/e2e/`) cover the core journeys against the running stack and are wired into CI.

## Phase 7 — Hardening, CI/CD, Deployment

**Deliverables**
- CI workflows for lint, type-check, unit/integration tests, Prisma validation, Docker builds, security scanning, safe deployment.
- k6 load tests for voting and leaderboard.
- Production Compose overlay, Nginx TLS/proxy config, health/readiness checks, monitoring hooks.
- Backups/restore and migration runbooks.
- Final docs and ADRs.

**Acceptance**
- CI is green on the main branch.
- Load tests meet agreed latency/error targets.
- Production deployment uses safe migrations, non-root containers, internal database/Redis networking, and managed secrets.

**Status:** Implemented. GitHub Actions CI covers lint, type-check, unit tests, PostgreSQL/Redis-backed integration tests, Playwright browser E2E tests against a seeded Docker stack, Docker builds, Compose validation, dependency audit, secret scanning, and Trivy filesystem scanning; Dependabot tracks npm/Actions/Docker updates. A manual deploy workflow runs `prisma migrate deploy` before restarting the production overlay. k6 load tests cover leaderboard reads and voting. Nginx adds TLS-ready config with HSTS, security headers, gzip, edge rate limits, request-id propagation, and shared proxy locations. Backup/restore scripts, an operations runbook, and ADR 0006 document migrations, rollback, dead-letter replay, monitoring, and incident response. The database-gated suites run against a live Postgres in CI; locally they remain gated on `RUN_DATABASE_TESTS=true`.

## Prioritized Implementation Checklist

### P0 — Foundation and security
- [x] Workspace, TypeScript, ESLint, Turborepo scaffold (Phase 0).
- [x] Docker Compose PostgreSQL/Redis with volumes and health checks (Phase 0).
- [x] Environment example, docs skeleton, initial ADRs (Phase 0).
- [x] Full Prisma schema, migrations, seeds, constraint tests.
- [x] Auth, token rotation, password reset/verification, CSRF/CORS/rate limits.
- [x] Organization membership guard, RBAC matrix, tenant isolation tests.

### P1 — Core domain
- [x] Organizations, memberships, departments.
- [x] Awards and rounds with state machines.
- [x] Nominations with approval workflow.
- [x] Voting engine with concurrency and self-vote prevention.
- [x] Results, ties, finalization, point idempotency.

### P2 — Async and realtime
- [x] Transactional outbox processor with retry/dead-letter.
- [x] BullMQ queues and Redis cache/rate limiting.
- [x] Notifications and email jobs.
- [x] Socket.IO gateway with room authorization.

### P3 — Product experience
- [x] Landing/auth pages.
- [x] App shell and organization switcher.
- [x] Dashboard widgets and live updates.
- [x] Awards/nominations/voting/leaderboard/settings/admin pages.
- [x] Accessibility, responsive polish, Playwright coverage.

### P4 — Production readiness
- [x] CI workflows and security scanning.
- [x] Production Dockerfiles and Nginx/TLS config.
- [x] k6 load tests and query/index tuning.
- [x] Monitoring, backups, migration/deployment runbooks.
- [x] Final documentation and ADR updates.
