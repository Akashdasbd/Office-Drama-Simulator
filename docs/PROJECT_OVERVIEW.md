# Office Drama Simulator — Project Overview

## Purpose

Office Drama Simulator is a multi-tenant SaaS platform for employee entertainment and gamification. Organizations create workspaces, define humorous awards, collect nominations from employees, run time-boxed voting rounds, finalize winners, and maintain a points-based leaderboard.

The product should feel playful and social while remaining reliable, secure, auditable, and operationally simple. PostgreSQL is the source of truth for all business data, including votes and final results.

## Target Users

- **Employees:** nominate colleagues, vote in active rounds, view results and leaderboards, and receive notifications.
- **Managers:** moderate nominations and help run rounds within their organization.
- **Admins / Owners:** configure the organization, departments, awards, members, and voting rounds.
- **Super Admin:** platform-level operator with tightly controlled and audited capabilities.

## Core User Journeys

1. A user registers, verifies their email, and logs in.
2. A user creates an organization or joins an existing organization.
3. An admin or manager creates departments, awards, and a voting round for one award.
4. Employees nominate colleagues for the award; self-nomination is not allowed.
5. Admins/managers approve or reject nominations.
6. Employees cast one vote for an approved nomination during the active voting window; self-voting is not allowed.
7. The round closes and results are finalized. Tied winners are supported.
8. Winners receive the award's points exactly once through an idempotent point transaction.
9. The leaderboard updates, notifications are delivered, and realtime subscribers see safe updates.
10. Audit logs and finalized results preserve an auditable history.

## Agreed Product Decisions

- One award per voting round.
- One vote per eligible user per round.
- Nominations require approval; self-nomination is prohibited.
- Only finalized award winners earn award points.
- Initial authentication is email/password with email verification and password reset; social OAuth and two-factor authentication are deferred.
- Organization roles are `SUPER_ADMIN`, `OWNER`, `ADMIN`, `MANAGER`, and `EMPLOYEE`.
- Every organization-scoped request validates active membership and permissions server-side.
- The visual language follows the supplied mockups: violet/purple brand surfaces, gold accents, playful office illustrations, friendly copy, and clear dashboard cards.

## Scope

### In scope

- Auth, users, organizations, memberships, departments, awards, nominations, voting, leaderboard, notifications, audit logs, and outbox events.
- REST API under `/api/v1` with Swagger/OpenAPI.
- PostgreSQL/Prisma, Redis, BullMQ, Socket.IO, transactional outbox.
- Next.js App Router frontend with responsive SaaS dashboard and feature-based organization.
- Docker Compose, production Dockerfiles, Nginx reverse proxy configuration, CI workflows, tests, and documentation.

### Deferred

- Social OAuth providers.
- Two-factor authentication.
- Billing/subscriptions.
- Complex department hierarchies and custom role builders.
- Participation points beyond finalized winners.
- Native mobile applications.

## Non-functional Requirements

- **Security:** Argon2id password hashing, token rotation, tenant isolation, RBAC, validation, rate limiting, CSRF/CORS, security headers, audit logging.
- **Reliability:** database transactions for critical writes, transactional outbox, idempotent consumers, retry and dead-letter handling, persistent PostgreSQL and Redis storage.
- **Performance:** indexed tenant queries, paginated lists, cached leaderboard reads, load-tested voting paths.
- **Maintainability:** strict TypeScript, modular monolith boundaries, no controller business logic, ADRs, and tests beside critical features.
- **Observability:** structured logs, request correlation IDs, health endpoints, outbox/queue monitoring.

## Implementation Status

Phases 0–7 are implemented and code-verified: the full Prisma schema/migration with database checks and triggers, seed fixtures, structured logging, request IDs, API error/response envelopes, health/readiness endpoints, auth/RBAC, organizations/memberships/departments, awards/rounds/nominations, transactional voting and results, outbox processing, BullMQ queues/workers, notifications, Socket.IO realtime, the Next.js dashboard, and production hardening (CI, security scanning, load tests, Nginx/TLS, backups, runbook, ADRs). See `docs/DEVELOPMENT_ROADMAP.md` and `docs/RUNBOOK.md`.

## Glossary

- **Organization / Tenant:** an isolated workspace with its own members, awards, rounds, votes, and results.
- **Membership:** the relationship between a user and an organization, including role and status.
- **Award:** a funny category with a description, icon, and non-negative point value.
- **Voting Round:** a time-boxed cycle tied to exactly one award.
- **Nomination:** a proposal that a member be considered for an award in a round.
- **Vote:** a member's selection of one approved nomination in an open round.
- **Voting Result:** an immutable finalized winner snapshot for a round.
- **Outbox Event:** a domain event persisted in the same transaction as the business change for reliable asynchronous processing.
