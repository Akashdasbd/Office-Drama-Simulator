# ADR 0006 — Production Hardening, CI/CD, and Operations

## Status
Accepted

## Context
Phases 0–6 delivered the application features. Production readiness requires automated verification,
safe deployment, load testing, backups, and operational documentation.

## Decisions

### Continuous Integration
- GitHub Actions runs lint, type-check, and unit tests on every push/PR.
- A separate job spins up PostgreSQL 16 and Redis 7 service containers, applies migrations, and runs
  the database-gated integration suite (`RUN_DATABASE_TESTS=true`).
- Docker images are built (not pushed) to validate the multi-stage Dockerfiles and Compose config.
- Security job runs `pnpm audit`, gitleaks secret scanning, and Trivy filesystem scanning.
- Dependabot keeps npm, GitHub Actions, and Docker base images current.

### Deployment
- Deployments are manually triggered (`workflow_dispatch`) against a protected GitHub environment.
- The deploy workflow pulls the release, rebuilds images, runs `prisma migrate deploy`, and restarts
  the Compose stack — migrations always run before the new containers start.
- Production uses `docker-compose.prod.yml` with the Nginx overlay; PostgreSQL and Redis are internal
  only, containers run as non-root, and secrets come from the environment/secret manager.

### Nginx edge
- TLS server block (443) with HSTS, security headers, HTTP/2, and certificate mounts.
- Shared proxy locations live in `conf.d/office-drama-locations.inc`.
- Edge rate limits (`limit_req`) complement API-level Redis rate limiting.
- WebSocket upgrade proxying for `/socket.io/` with a long read timeout.

### Load Testing
- k6 scenarios in `load-tests/` cover leaderboard reads and vote casting with ramping virtual users.
- Thresholds enforce p95 latency and error-rate targets; 409 responses are treated as expected under
  concurrent voting.

### Backups and Runbooks
- `infrastructure/scripts/backup.sh` and `restore.sh` cover PostgreSQL dumps and Redis snapshots.
- `docs/RUNBOOK.md` documents migrations, rollback, dead-letter replay, monitoring, and incident steps.

### Monitoring Hooks
- Structured JSON logs (Pino) with request/user/organization correlation and secret redaction.
- `/api/v1/health` and `/api/v1/health/ready` endpoints for liveness/readiness.
- `x-request-id` propagated end-to-end (Nginx → API → logs → response).
- Outbox status query and audit log queries for operational visibility.

## Consequences
- Every merge is gated by automated checks; deployments are repeatable and migration-safe.
- Security scanning and dependency updates are continuous rather than ad hoc.
- Load and operational procedures are documented and executable.
