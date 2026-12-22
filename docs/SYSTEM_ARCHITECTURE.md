# System Architecture

## Architectural Style

Office Drama Simulator is a modular monolith. A single NestJS API process owns the backend modules, but each module has explicit boundaries and communicates through exported application interfaces or domain events. This keeps transactions simple and deployment operationally light while preserving clear seams for future extraction if scale requires it.

Core architectural patterns:

- Layered modules: presentation, application, domain, and infrastructure where complexity warrants it.
- Domain events persisted through a transactional outbox.
- PostgreSQL as the authoritative store for votes, results, points, and audit history.
- Redis as a cache, rate-limit backend, queue transport, and Socket.IO adapter—not permanent business storage.
- BullMQ for asynchronous jobs with retry and dead-letter handling.
- Socket.IO for organization-scoped and user-scoped realtime updates.

## High-level Component Diagram

```mermaid
flowchart LR
    Browser[Next.js Web App] -->|HTTPS /api/v1| Nginx[Nginx / Reverse Proxy]
    Browser <-->|WSS Socket.IO| Nginx
    Nginx --> API[NestJS API]
    Nginx --> Web[Next.js Server]

    API --> PG[(PostgreSQL)]
    API --> Redis[(Redis)]
    API --> SMTP[Email Provider / Log Transport]
    API --> Queue[BullMQ Queues]
    Queue --> Redis
    API --> Outbox[Outbox Processor]
    Outbox --> PG
    Outbox --> Queue
```

## Monorepo Structure

```text
office-drama/
  apps/
    web/                         # Next.js App Router frontend
    api/                         # NestJS backend
  packages/
    shared-types/                # Serializable enums and API contracts only
    eslint-config/
    typescript-config/
  infrastructure/
    docker/
    nginx/
    scripts/
  docs/
    PROJECT_OVERVIEW.md
    SYSTEM_ARCHITECTURE.md
    DATABASE_DESIGN.md
    API_SPECIFICATION.md
    SECURITY.md
    DOCKER_SETUP.md
    DEVELOPMENT_ROADMAP.md
    ADR/
  docker-compose.yml
  docker-compose.prod.yml
  pnpm-workspace.yaml
  turbo.json
  .env.example
  README.md
```

Only serializable contracts belong in `packages/shared-types`. Prisma models, NestJS providers, and frontend runtime code stay inside their respective apps.

## Backend Module Map

| Module | Responsibility | Key boundaries |
| --- | --- | --- |
| `auth` | Registration, login, logout, refresh rotation, verification, password reset, tokens, sessions | Owns credentials and session security; does not own organization business rules |
| `users` | User profile and safe user representation | Exposes safe user summaries to other modules |
| `organizations` | Workspace lifecycle, settings, organization listing | Creates owner membership atomically |
| `memberships` | Membership lifecycle, role changes, active membership checks | Owns role/permission resolution for organization access |
| `departments` | Department CRUD within an organization | Tenant-scoped; references organization memberships for assignments |
| `awards` | Award definitions, points, active state | Tenant-scoped; validates non-negative points |
| `nominations` | Submit, list, approve, reject, withdraw nominations | Enforces nomination window, uniqueness, and self-nomination rule |
| `voting` | Voting rounds, voting, tallying, finalization | Owns voting transactions, concurrency, result snapshots, point award orchestration |
| `leaderboard` | Point aggregation and ranked leaderboard views | Reads finalized point transactions; uses safe cache invalidation |
| `notifications` | In-app notifications and read state | Organization/user scoped; delivered through outbox workflows |
| `audit-logs` | Append-only security and business audit records | Written through application services; never edited by clients |
| `outbox-events` | Persist, claim, process, retry events | Reliable async foundation for other modules |
| `health` | Liveness/readiness endpoints | Operational only |

### Layer conventions

- **Presentation:** controllers, WebSocket gateways, DTOs, Swagger decorators. No business logic.
- **Application:** use cases/services, authorization, transaction orchestration, repositories interfaces, event creation.
- **Domain:** entities/value objects/invariants and state transitions independent of NestJS and Prisma where practical.
- **Infrastructure:** Prisma repositories, Redis/BullMQ adapters, email sender, socket publisher.

Avoid creating empty layers for trivial modules. The goal is clear boundaries, not ceremony.

## Request Flow and Tenancy

1. A request arrives at `/api/v1/...`.
2. Correlation/request ID middleware attaches a request context.
3. ValidationPipe validates and transforms DTOs.
4. JWT guard authenticates the user from the access token/cookie.
5. For organization routes, an organization membership guard resolves `organizationId` from the route and verifies an `ACTIVE` membership for the authenticated user.
6. Role/permission checks verify the required capability (for example, award management or nomination approval).
7. The controller calls an application service.
8. The service executes repository queries scoped by `organizationId` and performs writes inside transactions where required.
9. Critical transactions write business rows and outbox events together.
10. The response uses a consistent envelope; errors are mapped to safe error responses.

Client-provided organization IDs are always treated as untrusted input. Authorization is derived from the authenticated user plus the membership record, and every tenant-owned query includes the organization scope.

## Authentication and Authorization

- Access tokens are short-lived JWTs.
- Refresh tokens are rotated on use, stored hashed in `RefreshSession`, and bound to secure HttpOnly cookies. Reuse of an old refresh token revokes the session family.
- Passwords are hashed with Argon2id.
- Email verification and password reset use hashed, single-use, expiring tokens.
- CSRF protection applies to state-changing requests authenticated by cookies.
- Organization RBAC matrix:

| Capability | SUPER_ADMIN | OWNER | ADMIN | MANAGER | EMPLOYEE |
| --- | --- | --- | --- | --- | --- |
| View organization resources | Yes (audited) | Yes | Yes | Yes | Yes |
| View/edit own profile | Yes | Yes | Yes | Yes | Yes |
| Update organization settings | Yes (audited) | Yes | Yes | No | No |
| Manage members and roles | Yes (audited) | Yes | Yes | No | No |
| Transfer organization ownership | No | Yes | No | No | No |
| Manage departments | Yes | Yes | Yes | No | No |
| Manage awards | Yes | Yes | Yes | No | No |
| Create/transition voting rounds | Yes | Yes | Yes | Yes | No |
| Submit nominations | Yes | Yes | Yes | Yes | Yes |
| Approve/reject nominations | Yes | Yes | Yes | Yes | No |
| Vote | Yes | Yes | Yes | Yes | Yes |
| View results/leaderboard | Yes | Yes | Yes | Yes | Yes |
| Read own notifications | Yes | Yes | Yes | Yes | Yes |

The permission matrix is implemented centrally and covered by RBAC tests. Super Admin actions are explicitly audited.

## Voting Engine Architecture

Voting is a dedicated application service with the following invariants:

- The round must belong to the organization, be in `VOTING_OPEN`, and be within its voting window at transaction time.
- The nomination must be `APPROVED` and belong to the same round and organization.
- The voter must have an `ACTIVE` membership in the organization.
- The nominee must be an active member of the same organization.
- The voter cannot be the nominee (self-vote prevention).
- One voter can cast one vote per round (database unique constraint).
- Vote insertion and duplicate handling occur in a transaction; concurrent requests produce exactly one vote and a controlled conflict response.
- Votes are immutable. Results are computed from persisted votes on closing/finalization.
- Finalization creates immutable winner snapshots, idempotent point transactions, audit records, and outbox events. Tied winners are supported, one result row per winner.

## Transactional Outbox

Critical writes persist domain changes and an `OutboxEvent` in the same PostgreSQL transaction.

Events: `nomination.created`, `nomination.approved`, `vote.cast`, `voting.closed`, `winner.announced`, `leaderboard.updated`, `notification.created`.

Processing model:
- Claim available events using `FOR UPDATE SKIP LOCKED` or equivalent atomic leasing.
- Mark events processing with a lease owner and expiry to avoid concurrent duplicate processing.
- Publish/handle events with idempotency keys derived from event IDs.
- On failure, record the error, increment attempts, and schedule retry with backoff.
- Exhausted events are marked dead-letter and surfaced for operations.
- Redis/queue outages do not lose events; the outbox remains in PostgreSQL.

## Redis and BullMQ

Redis is used for:
- Leaderboard cache with safe invalidation.
- Rate limiting.
- Queue infrastructure.
- Socket.IO scaling adapter.

BullMQ queues:
- Notifications.
- Email delivery.
- Voting deadline processing.
- Leaderboard recalculation.
- Cleanup jobs.

Queues use retry/backoff policies and dead-letter handling. Scheduled jobs are convenience triggers; business rules still re-check database timestamps during transaction execution.

## Realtime Architecture

The NestJS WebSocket gateway authenticates the JWT during connection, verifies active organization membership before joining organization rooms, and allows user-specific rooms only for the authenticated user. Events include:

- Live voting totals.
- Leaderboard updates.
- Notifications.
- Winner announcements.

Payloads contain only safe, organization-scoped information. Voter identities, emails, and private moderation data are never broadcast.

## Frontend Architecture

`apps/web` uses the Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod, and Zustand only for client-only UI state.

Feature folders under `src/features` own domain UI, hooks, and API calls. Shared components live under `src/components`, and infrastructure helpers live under `src/lib`.

Server state is owned by TanStack Query. Mutations invalidate relevant queries and, where appropriate, socket events trigger refetches. Organization context drives navigation, queries, and socket subscriptions. Loading, empty, error, and success states are explicit on every data-driven page.

## Deployment Architecture

Production topology:

- `nginx` terminates TLS and routes `/api` and `/socket.io` to the API and `/` to the web app.
- `web` runs the Next.js standalone server as a non-root user.
- `api` runs the NestJS process as a non-root user.
- `postgres` and `redis` communicate only over the internal Docker network and are not published publicly.
- PostgreSQL and Redis use persistent volumes.
- Health checks gate startup and restarts.
- Secrets come from environment configuration/secret management, never baked into images.

## Architectural Trade-offs

- **Modular monolith vs. microservices:** lower operational complexity and stronger transactional guarantees now; module boundaries preserve extraction options.
- **PostgreSQL vs. Redis votes:** PostgreSQL provides durability and constraints; Redis accelerates reads and broadcasts only.
- **Outbox vs. direct publish:** slightly higher latency and more moving parts, but eliminates lost domain events when a process or broker fails.
- **One award per round:** simpler unique vote rules and clearer round semantics; multi-award campaigns can be modeled later through a higher-level campaign aggregate.
- **Winner-only points:** predictable, auditable leaderboard and simple idempotency; participation mechanics can be added later with configurable point rules.
