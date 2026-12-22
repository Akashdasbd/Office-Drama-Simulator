# Security

## Security Goals

- Protect tenant data and prevent cross-organization leakage.
- Ensure votes, final results, and awarded points are tamper-resistant and auditable.
- Protect credentials, sessions, and tokens.
- Prevent abuse of auth and voting endpoints.
- Operate safely under concurrency and partial failures.
- Never expose sensitive data through API responses, logs, or realtime broadcasts.

## Threat Model and Mitigations

### Cross-tenant access (High)
- **Threat:** authenticated user guesses or submits another organization's IDs.
- **Mitigations:** organization membership guard on every tenant route; organization-scoped repository queries; composite tenant constraints; tests with multi-organization users; optional PostgreSQL RLS as defense-in-depth. Never trust client-supplied organization IDs without a membership check.

### Vote manipulation and concurrency (High)
- **Threat:** duplicate or simultaneous votes, self-votes, votes after deadline, voting for unapproved nominations.
- **Mitigations:** transaction-time checks, unique `(roundId, voterMembershipId)` constraint, self-vote checks, round status/window validation, immutable votes, controlled conflict responses, integration tests with concurrent requests. Redis is never the authoritative vote store.

### Credential and session compromise (High)
- **Threat:** password cracking, stolen refresh tokens, replay, account enumeration.
- **Mitigations:** Argon2id hashing, strong password policy, short-lived access tokens, rotating refresh tokens stored hashed, reuse detection revoking session families, secure HttpOnly cookies, rate limiting, generic forgot-password responses, session/audit logging.

### CSRF and CORS (Medium)
- **Threat:** malicious sites trigger authenticated mutations or read cross-origin responses.
- **Mitigations:** strict CORS allowlist with credentials, CSRF token/origin validation for cookie-authenticated state-changing routes, SameSite cookies, no wildcard origins in production.

### Injection and unsafe input (Medium)
- **Threat:** SQL injection, XSS, unsafe URLs, mass assignment.
- **Mitigations:** Prisma parameterization, DTO validation with whitelist/forbidNonWhitelisted, output encoding/React escaping, URL/icon validation, size limits, no `any`, code review and dependency scanning.

### Authorization bypass (High)
- **Threat:** employee performs admin actions or accesses moderation endpoints.
- **Mitigations:** centralized RBAC permission matrix, role guards plus membership guards, service-level authorization for ownership-sensitive operations, tests for every role and failure path, audit logging.

### Realtime data leakage (Medium)
- **Threat:** socket clients join other organization rooms or receive private payloads.
- **Mitigations:** JWT authentication on connect, organization membership verification before room join, user-room ownership checks, safe event projections, cross-tenant socket tests, Redis adapter for consistent multi-instance room state.

### Asynchronous processing failures (Medium)
- **Threat:** lost events, duplicate processing, double points/notifications, retry storms.
- **Mitigations:** transactional outbox, atomic claiming with leases/SKIP LOCKED, idempotency keys, bounded retries with backoff, dead-letter state, monitoring and manual replay procedures.

### Dependency and secret exposure (Medium)
- **Threat:** vulnerable packages or leaked credentials.
- **Mitigations:** lockfile usage, dependency scanning in CI, secret scanning, `.env` ignored, no secrets in Docker images/logs, example environment values only, rotation-friendly configuration.

### Resource exhaustion / abuse (Medium)
- **Threat:** brute force, voting spam, oversized requests, expensive queries.
- **Mitigations:** Redis-backed rate limits, request size limits, pagination caps, indexed queries, query timeouts/monitoring, load testing with k6.

## Authentication Controls

- Passwords hashed with Argon2id using tuned memory/time/parallelism parameters; never logged or returned.
- Email normalized and unique; registration does not reveal sensitive internal state.
- Email verification and password reset tokens are random, hashed at rest, single-use, and expiring.
- Refresh sessions are tracked in PostgreSQL; token rotation invalidates old tokens and detects reuse.
- Logout revokes the current session; password reset revokes active sessions.
- Cookies: `HttpOnly`, `Secure` in production, controlled `SameSite`, scoped path/domain.
- Access token lifetime kept short; refresh lifetime bounded.

## Authorization Controls

- Roles: `SUPER_ADMIN`, `OWNER`, `ADMIN`, `MANAGER`, `EMPLOYEE`.
- Membership status must be `ACTIVE` for organization access.
- Permission matrix is defined centrally and tested.
- Ownership transfer and last-owner removal protections are transactional.
- Super Admin access is restricted, explicitly audited, and not granted through ordinary organization memberships unless intentionally modeled.

## Audit Logging

Log security-relevant and privileged actions with actor, organization, action, entity, request ID, timestamp, and safe metadata:
- Login/logout/refresh anomalies.
- Registration, verification, password reset.
- Organization creation/update, membership/role changes, ownership transfer.
- Award/round lifecycle changes.
- Nomination moderation and vote submission/finalization.
- Outbox dead-letter/manual operations.

Audit logs are append-only and redact passwords/tokens/secrets. Avoid logging full sensitive payloads.

## Data Protection

- Tenant-scoped queries and database constraints are mandatory.
- Sensitive fields are never included in serializers.
- Soft-delete data respects retention policies.
- Backups and volume storage are protected at the infrastructure layer.
- Production secrets come from environment/secret manager and are never committed.

## Security Verification Checklist

- [x] Auth flows and token rotation tested, including reuse detection.
- [x] RBAC matrix tested for each role and negative case.
- [x] Cross-tenant API and WebSocket tests pass.
- [x] Duplicate/self/concurrent/expired voting tests pass.
- [x] Rate limits active on auth and voting (health endpoints exempt).
- [x] CSRF/CORS/security headers verified.
- [x] Validation rejects unknown fields and invalid payloads.
- [x] Audit logs capture privileged actions.
- [x] Outbox retries, idempotency, and dead-letter paths tested.
- [x] Dependency and secret scans run in CI.
- [x] No secrets in repository, logs, Docker images, or responses.
- [x] Load tests cover voting and leaderboard paths.
