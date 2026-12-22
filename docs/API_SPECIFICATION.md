# API Specification

## Base Contract

- Base URL: `/api/v1`
- Content type: `application/json`
- Authentication: short-lived JWT access token (Bearer header or secure cookie, depending on client strategy).
- Organization context: organization ID is always present in the route or resolved from the authenticated user's active membership; never trust a client-provided tenant claim without authorization.
- Swagger/OpenAPI: generated at `/api/docs` in development.
- Request validation: DTO validation with whitelist and rejection of unknown fields.

### Success envelope

```json
{
  "data": {},
  "meta": {
    "requestId": "uuid",
    "page": 1,
    "pageSize": 20,
    "total": 42,
    "totalPages": 3
  }
}
```

`meta` is optional depending on the endpoint.

### Error envelope

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [],
    "requestId": "uuid"
  }
}
```

Common codes: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `ROUND_NOT_OPEN` (409), `ALREADY_VOTED` (409), `SELF_VOTE_NOT_ALLOWED` (409), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500). Internal errors never expose stack traces or secrets.

## Authentication

### `POST /auth/register`
- Public.
- Body: `{ "name": string, "email": string, "password": string }`.
- Rules: valid email, normalized lowercase; password minimum length and complexity policy; name length limits.
- Behavior: creates user with Argon2id password hash, creates verification token, queues/emits verification email, returns safe user summary and auth session (or requires verification according to final policy). Never returns password hash.
- Errors: `EMAIL_ALREADY_EXISTS` (409), `VALIDATION_ERROR` (400).

### `POST /auth/login`
- Public; rate-limited.
- Body: `{ "email": string, "password": string, "rememberMe"?: boolean }`.
- Behavior: verifies credentials using constant-time verification, rejects suspended/unverified accounts according to policy, creates rotating refresh session, sets secure HttpOnly refresh cookie, returns access token and user summary.
- Errors: `INVALID_CREDENTIALS` (401), `ACCOUNT_LOCKED`/`EMAIL_NOT_VERIFIED` as applicable.

### `POST /auth/refresh`
- Uses refresh cookie or body token according to documented client mode.
- Rotates refresh token; detects reuse and revokes session family.
- Returns new access token and safe user summary.
- Errors: `INVALID_REFRESH_TOKEN` (401), `SESSION_REVOKED` (401).

### `POST /auth/logout`
- Authenticated or refresh-cookie based.
- Revokes current refresh session and clears cookies.
- Returns `204 No Content`.

### `GET /auth/me`
- Authenticated.
- Returns safe user profile, active memberships, and current organization context metadata.

### Email verification and password reset
- `POST /auth/verify-email` `{ "token": string }`.
- `POST /auth/resend-verification` authenticated or by email with rate limit.
- `POST /auth/forgot-password` `{ "email": string }` — always returns generic success to prevent account enumeration.
- `POST /auth/reset-password` `{ "token": string, "newPassword": string }` — single-use, expiry checked, revokes sessions.

## Organizations

### `POST /organizations`
- Auth required.
- Body: `{ "name": string, "slug": string, "description"?: string }`.
- Creates organization and OWNER membership atomically.
- Errors: `SLUG_ALREADY_EXISTS` (409), `VALIDATION_ERROR` (400).

### `GET /organizations`
- Auth required.
- Returns organizations where the authenticated user has an active membership, with role summary.
- Supports pagination.

### `GET /organizations/:id`
- Auth required + active membership in `:id`.
- Returns organization details and the caller's role/permissions.

### `PATCH /organizations/:id`
- Auth required + OWNER/ADMIN (or audited SUPER_ADMIN).
- Body: partial `{ "name"?, "slug"?, "description"?, "settings"? }`.
- Validates settings schema; slug uniqueness.
- Writes audit log.

## Memberships

- `GET /organizations/:id/members` — active membership; pagination, search, role/status filters; safe member summaries.
- `POST /organizations/:id/members` — OWNER/ADMIN; invite/add member by email or user ID; validates no duplicate membership.
- `PATCH /organizations/:id/members/:membershipId` — OWNER/ADMIN; update role/status; ownership transfer rules; audit log.
- `DELETE /organizations/:id/members/:membershipId` — OWNER/ADMIN; removes/soft-leaves member; cannot remove last owner; audit log.

Member responses never include email addresses unless the caller has permission and the endpoint is explicitly administrative.

## Departments

- `GET /organizations/:id/departments` — active membership; pagination/search.
- `POST /organizations/:id/departments` — OWNER/ADMIN; body `{ "name", "description"?, "color"? }`.
- `PATCH /organizations/:id/departments/:departmentId` — OWNER/ADMIN.
- `DELETE /organizations/:id/departments/:departmentId` — OWNER/ADMIN; handle assigned members safely.

## Awards

### `POST /organizations/:id/awards`
- OWNER/ADMIN.
- Body: `{ "name": string, "description": string, "icon"?: string, "category"?: string, "points": integer >= 0, "isActive"?: boolean }`.
- Errors: `AWARD_NAME_EXISTS` (409), validation errors.

### `GET /organizations/:id/awards`
- Active membership; pagination, search, active filter.

### `PATCH /awards/:id`
- OWNER/ADMIN of the award's organization.
- Partial update; cannot set negative points; audit log.

## Voting and Nominations

### `POST /organizations/:id/rounds`
- OWNER/ADMIN/MANAGER.
- Body: `{ "awardId": uuid, "title": string, "description"?: string, "startsAt": ISO-8601, "endsAt": ISO-8601, "nominationsStartAt"?: ISO-8601, "nominationsEndAt"?: ISO-8601 }`.
- Validates award belongs to organization, `endsAt > startsAt`, and timestamp ordering.
- Creates round in `DRAFT`.

### `GET /organizations/:id/rounds`
- Active membership; pagination, status/award filters; includes safe summary (award, status, timestamps, counts).

### `POST /rounds/:id/open`
- OWNER/ADMIN/MANAGER; organization membership guard.
- Opens the appropriate phase or transitions status according to body/policy (nominations or voting). Validates current status, timestamps, and actor permission. Writes audit log and outbox event where relevant.

### `POST /rounds/:id/close`
- OWNER/ADMIN/MANAGER.
- Closes nominations or voting according to current state; validates transition; writes audit/outbox events.
- Closing voting triggers tally/result preparation; finalization remains explicit or can be part of close policy documented in implementation.

### `POST /rounds/:id/nominations`
- Active member of round's organization.
- Body: `{ "nomineeMembershipId": uuid, "reason": string }`.
- Validates round phase/window, nominee active membership in same organization, no self-nomination, no duplicate nominee in round, reason length.
- Returns created nomination (PENDING).
- Errors: `NOMINATION_CLOSED` (409), `DUPLICATE_NOMINATION` (409), `SELF_NOMINATION_NOT_ALLOWED` (409), `NOMINEE_NOT_ELIGIBLE` (409/422).

### `GET /rounds/:id/nominations`
- Authenticated member of round's organization.
- Pagination, status filter (public safe fields only), search.

### `PATCH /nominations/:id/approve` and `PATCH /nominations/:id/reject`
- MANAGER/ADMIN/OWNER of nomination's organization.
- Optional `{ "moderationNote": string }`.
- Allowed only before voting finalization and from valid status; transactional status update + audit log + outbox event.
- Rejected/withdrawn nominations cannot be voted on.

### `POST /nominations/:id/votes`
- Active member of nomination's organization.
- Votes for an approved nomination in an open, in-window round.
- Transactional checks: organization, active voter membership, round state/time, nomination approval/ownership, self-vote prevention, unique voter-per-round constraint.
- Returns created vote summary; duplicate/concurrent conflict is controlled.
- Errors: `ROUND_NOT_OPEN` (409), `VOTING_WINDOW_CLOSED` (409), `ALREADY_VOTED` (409), `SELF_VOTE_NOT_ALLOWED` (409), `NOMINATION_NOT_APPROVED` (409), `VOTER_NOT_ELIGIBLE` (403).

### `GET /rounds/:id/results`
- Active member of round's organization.
- If not finalized, returns current status and safe progress/tally availability according to policy; if finalized, returns immutable results.
- Includes winners, vote counts, tie metadata, finalized timestamp; no voter identities.

### `POST /rounds/:id/finalize`
- OWNER/ADMIN/MANAGER.
- Allowed when voting is closed/ended and not already finalized; idempotent behavior returns existing finalized result or `409`/existing snapshot based on documented contract.
- Transactionally computes tallies from votes, creates winner result rows (including ties), awards points once per winner with unique idempotency keys, writes audit log and `winner.announced`/`leaderboard.updated`/outbox events.
- Errors: `ROUND_NOT_READY` (409), `ALREADY_FINALIZED` (409 or idempotent response).

## Leaderboard

### `GET /organizations/:id/leaderboard`
- Active membership.
- Query: `page`, `pageSize`, optional `period` (`all-time`, future periods).
- Returns ranked members with points, awards won, safe profile/avatar summary, and tie-aware ranking metadata.
- Reads from authoritative point transactions; may use Redis cache with explicit invalidation.

## Notifications

### `GET /notifications`
- Authenticated.
- Returns only the caller's notifications, optionally filtered by organization; pagination and unread count.

### `PATCH /notifications/:id/read`
- Authenticated owner only; marks read idempotently.
- Cross-user access returns `404` to avoid leaking existence.

## Common Query Parameters

- `page` (default 1), `pageSize` (default 20, max 100).
- `search` where supported.
- `status`, `role`, `awardId`, `organizationId` filters where appropriate and authorized.
- `sort` restricted to allowlisted fields and directions.

## Security and Performance Notes

- All organization-scoped routes require active membership even when a role guard is used.
- Permission failures return `403`; inaccessible tenant resources should avoid leaking existence where practical.
- Rate limits apply to auth, refresh, password reset, voting, and sensitive writes.
- Mutating endpoints validate CSRF when cookie-authenticated.
- List endpoints are paginated and indexed for their filter/sort paths.
- Realtime events are safe projections; no emails, voter identities, or private moderation notes.
