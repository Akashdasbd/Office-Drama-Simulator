# Operations Runbook

## Pre-deployment Checklist

- [ ] CI is green (lint, type-check, unit tests, integration tests, Docker builds, security scans).
- [ ] `.env` is populated from a secret manager; no placeholder secrets (`infrastructure/scripts/check-env.sh`).
- [ ] `JWT_ACCESS_SECRET` and `CSRF_SECRET` are at least 32 random characters.
- [ ] `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=lax` (or `strict`) in production.
- [ ] `CORS_ORIGIN` is the exact public web origin (no wildcards).
- [ ] TLS certificates are mounted at `infrastructure/nginx/certs` (never committed).
- [ ] A fresh database backup exists before applying migrations.

## Database Migrations

Migrations are plain SQL files under `apps/api/prisma/migrations/` and are applied with
`prisma migrate deploy` (never `migrate dev` in production).

```bash
# 1. Take a backup first
./infrastructure/scripts/backup.sh

# 2. Apply pending migrations (idempotent, safe to re-run)
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm api \
  npx prisma migrate deploy --schema prisma/schema.prisma

# 3. Verify migration status
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm api \
  npx prisma migrate status --schema prisma/schema.prisma
```

Migration rules:
- Never edit an already-applied migration; add a new migration instead.
- Additive changes (new nullable columns, indexes, tables) are preferred for zero-downtime deploys.
- Destructive changes require a backup and a documented rollback plan.
- Seed is for development/staging only: `npx tsx prisma/seed.ts` with a valid `DATABASE_URL`.

## Backup and Restore

```bash
# Backup PostgreSQL + Redis snapshot into ./backups
./infrastructure/scripts/backup.sh

# Restore PostgreSQL from a gzipped dump
./infrastructure/scripts/restore.sh ./backups/postgres-<timestamp>.sql.gz
```

Recommended schedule: daily automated backups with 30-day retention, plus an off-host copy.
Redis holds only caches/queues and can be rebuilt; the database is the source of truth.

## Rollback

1. Stop the stack: `docker compose -f docker-compose.yml -f docker-compose.prod.yml down`.
2. Check out the previous release tag/commit.
3. If a migration must be reverted, restore the pre-deploy backup with `restore.sh`.
4. Rebuild and start: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`.
5. Verify `/api/v1/health/ready` and `/api/v1/health`.

## Dead-Letter Outbox Events

Events that exhaust `OUTBOX_MAX_ATTEMPTS` move to `DEAD_LETTER`. Inspect and replay:

```sql
-- Inspect dead-letter events
SELECT id, event_type, aggregate_type, aggregate_id, attempts, last_error, updated_at
FROM outbox_events
WHERE status = 'DEAD_LETTER'
ORDER BY updated_at DESC
LIMIT 50;

-- Requeue a specific event for another processing attempt
UPDATE outbox_events
SET status = 'PENDING', attempts = 0, available_at = NOW(), locked_at = NULL, locked_by = NULL
WHERE id = '<event-id>';
```

Investigate `last_error` and the API logs (correlated by `requestId`) before replaying.

## Monitoring Hooks

- **Health:** `GET /api/v1/health` (liveness) and `GET /api/v1/health/ready` (database readiness).
- **Structured logs:** JSON logs via Pino with `requestId`, `userId`, and `organizationId` context;
  secrets are redacted. Ship stdout to your log aggregator.
- **Request correlation:** every response includes an `x-request-id` header.
- **Outbox health query:**

  ```sql
  SELECT status, COUNT(*) FROM outbox_events GROUP BY status;
  ```

- **Nginx:** `/health` endpoint for load-balancer checks; access/error logs in the container.

## Incident Response

- **API unhealthy:** check `docker compose logs api`; verify `DATABASE_URL`, `REDIS_URL`, and that
  PostgreSQL/Redis are healthy. The API falls back to in-memory rate limiting if Redis is down.
- **Auth failures:** confirm `JWT_ACCESS_SECRET` is consistent across API instances.
- **Suspicious activity:** query `audit_logs` by `organization_id`, `actor_user_id`, and `action`.
- **Rate-limit lockout:** check the `rate:*` keys in Redis; health endpoints are exempt.

## Automated Tests

- **Unit tests:** `pnpm test` (API Jest + web Vitest).
- **Database integration tests:** `RUN_DATABASE_TESTS=true pnpm test:integration` against a live PostgreSQL/Redis (cleans the database; never point at production).
- **Browser E2E:** `pnpm --filter @office-drama/web test:e2e` runs Playwright against the seeded Docker stack at `http://localhost:3000`. Configure `E2E_BASE_URL` to target another environment. The global setup clears API rate-limit keys in Redis before the run; if Redis is unreachable it continues without clearing.

## Security Verification

Run before every production release:
- `pnpm audit --audit-level=high`
- Secret scan (gitleaks in CI) and filesystem scan (Trivy in CI).
- Confirm no `.env` or TLS keys are tracked: `git ls-files | grep -E '\.env$|\.pem$|\.key$'`.
