# Database Design

## Principles

- PostgreSQL is the authoritative data store.
- UUID primary keys for externally visible identifiers.
- Timezone-aware `timestamptz` timestamps (`createdAt`, `updatedAt` where relevant).
- Tenant-owned tables include `organizationId` and are indexed by tenant and common query paths.
- Database constraints enforce uniqueness and critical invariants in addition to application validation.
- Critical business operations run in PostgreSQL transactions.
- Finalized voting results and point transactions are immutable and auditable.
- Never store plaintext passwords, refresh tokens, verification tokens, reset tokens, or secrets.

## ERD

```mermaid
erDiagram
    USER ||--o{ ORGANIZATION_MEMBERSHIP : has
    ORGANIZATION ||--o{ ORGANIZATION_MEMBERSHIP : has
    USER ||--o{ REFRESH_SESSION : owns
    USER ||--o{ EMAIL_VERIFICATION_TOKEN : verifies
    USER ||--o{ PASSWORD_RESET_TOKEN : resets
    USER ||--o{ NOTIFICATION : receives
    ORGANIZATION ||--o{ DEPARTMENT : contains
    ORGANIZATION ||--o{ AWARD : defines
    ORGANIZATION ||--o{ VOTING_ROUND : runs
    AWARD ||--o{ VOTING_ROUND : used_by
    VOTING_ROUND ||--o{ NOMINATION : has
    ORGANIZATION_MEMBERSHIP ||--o{ NOMINATION : nominee
    ORGANIZATION_MEMBERSHIP ||--o{ NOMINATION : nominator
    VOTING_ROUND ||--o{ VOTE : receives
    NOMINATION ||--o{ VOTE : receives
    ORGANIZATION_MEMBERSHIP ||--o{ VOTE : casts
    VOTING_ROUND ||--o{ VOTING_RESULT : produces
    ORGANIZATION_MEMBERSHIP ||--o{ VOTING_RESULT : wins
    ORGANIZATION_MEMBERSHIP ||--o{ POINT_TRANSACTION : earns
    VOTING_ROUND ||--o{ POINT_TRANSACTION : awards
    ORGANIZATION ||--o{ AUDIT_LOG : records
    USER ||--o{ AUDIT_LOG : actor
    ORGANIZATION ||--o{ OUTBOX_EVENT : emits
```

## Entity Definitions

### User
- `id` UUID PK.
- `email` normalized lowercase, unique, not null.
- `passwordHash` Argon2id hash, not null.
- `name`, optional avatar URL.
- `emailVerifiedAt` nullable timestamp.
- `status` (`ACTIVE`, `SUSPENDED`, `DELETED`).
- `createdAt`, `updatedAt`.
- Indexes: unique `email`, optional `createdAt` for admin listing.

### RefreshSession
- `id` UUID PK.
- `userId` FK → User.
- `tokenHash` unique, not null.
- `familyId` UUID for rotation reuse detection.
- `expiresAt`, `revokedAt`, `revokedReason`, `replacedBySessionId`.
- `userAgent`, `ipAddress` (privacy-conscious, optional).
- `createdAt`, `lastUsedAt`.
- Indexes: `tokenHash`, `(userId, revokedAt)`, `expiresAt`.

### EmailVerificationToken / PasswordResetToken
- UUID PK, `userId` FK, `tokenHash` unique, `expiresAt`, `usedAt`, `createdAt`.
- Indexes on `userId` and `expiresAt`.
- Single-use and expiry enforced by service transaction.

### Organization
- `id` UUID PK.
- `name`, `slug` unique, `description` optional.
- `settings` JSONB for safe, validated configuration (e.g., branding/ceremony settings).
- `ownerMembershipId` (resolved owner relationship; exact circular FK must be handled carefully or ownership represented through membership role with a constraint).
- `createdAt`, `updatedAt`, `deletedAt` (soft delete only if operationally needed).
- Indexes: unique `slug`.

### OrganizationMembership
- `id` UUID PK.
- `organizationId` FK → Organization.
- `userId` FK → User.
- `role` enum: `SUPER_ADMIN`, `OWNER`, `ADMIN`, `MANAGER`, `EMPLOYEE`.
- `status` enum: `ACTIVE`, `INVITED`, `SUSPENDED`, `LEFT`.
- `departmentId` nullable FK scoped to same organization.
- `joinedAt`, `invitedAt`, `leftAt`, `createdAt`, `updatedAt`.
- Unique `(organizationId, userId)`.
- Indexes: `(organizationId, status)`, `(userId, status)`, `(organizationId, departmentId)`.
- Domain rule: an organization has an owner; ownership transfer should be transactional and atomic.

### Department
- `id` UUID PK.
- `organizationId` FK.
- `name`, `description`, `color` optional.
- `createdAt`, `updatedAt`.
- Unique `(organizationId, name)`.
- Index `(organizationId)`.

### Award
- `id` UUID PK.
- `organizationId` FK.
- `name`, `description`, `icon` (safe identifier or URL), `category` optional.
- `points` integer with check `points >= 0`.
- `isActive` boolean default true.
- `createdAt`, `updatedAt`.
- Unique `(organizationId, name)`.
- Index `(organizationId, isActive)`.

### VotingRound
- `id` UUID PK.
- `organizationId` FK.
- `awardId` FK → Award; award must belong to the same organization.
- `title`, `description`.
- `status` enum: `DRAFT`, `NOMINATIONS_OPEN`, `NOMINATIONS_CLOSED`, `VOTING_OPEN`, `VOTING_CLOSED`, `FINALIZED`, `CANCELLED`.
- `nominationsStartAt`, `nominationsEndAt`, `startsAt`, `endsAt` (voting window).
- `closedAt`, `finalizedAt`, `finalizedById`.
- `createdAt`, `updatedAt`.
- Check: `endsAt > startsAt`; where nomination timestamps exist, validate ordering.
- Indexes: `(organizationId, status)`, `(awardId)`, `(organizationId, endsAt)`, `(status, endsAt)` for deadline jobs.
- Tenant integrity: composite unique `(organizationId, id)` to support tenant-aware composite foreign keys where practical.

### Nomination
- `id` UUID PK.
- `organizationId` FK, `roundId` FK → VotingRound, `nomineeMembershipId` FK → OrganizationMembership, `nominatorMembershipId` FK → OrganizationMembership.
- `reason` text, required and length-limited.
- `status` enum: `PENDING`, `APPROVED`, `REJECTED`, `WITHDRAWN`.
- `moderatedById` nullable membership ID, `moderatedAt`, `moderationNote`.
- `createdAt`, `updatedAt`.
- Unique `(roundId, nomineeMembershipId)` — one nomination per nominee per round.
- Check `nomineeMembershipId <> nominatorMembershipId` for self-nomination prevention at the database level where possible.
- Indexes: `(roundId, status)`, `(organizationId, status)`, `(nomineeMembershipId)`.
- Composite constraints should ensure round, nominee, and nominator belong to the same organization. Use composite unique keys and FKs or trigger-backed validation during migration if Prisma cannot express the full constraint.

### Vote
- `id` UUID PK.
- `organizationId` FK, `roundId` FK → VotingRound, `nominationId` FK → Nomination, `voterMembershipId` FK → OrganizationMembership.
- `createdAt`.
- Unique `(roundId, voterMembershipId)` — one vote per user per round.
- Check that voter is not the nominee: enforced in the voting transaction and, where practical, via a database trigger/constraint using round/nomination joins.
- Indexes: `(roundId, nominationId)` for tallies, `(organizationId, createdAt)`.
- Votes are immutable after creation; no update endpoint.

### VotingResult
- `id` UUID PK.
- `organizationId`, `roundId`, `awardId`, `winnerMembershipId`.
- `voteCount` integer, `isTie` boolean, `rank` integer.
- `snapshot` JSONB containing safe tally metadata for audit/reconstruction.
- `finalizedAt`, `finalizedById`.
- Unique `(roundId, winnerMembershipId)`; if no winners, persist a round-level result marker or status `FINALIZED` plus audit metadata.
- Indexes: `(organizationId, finalizedAt)`, `(roundId)`.
- Immutable once inserted.

### PointTransaction
- `id` UUID PK.
- `organizationId`, `membershipId`, `roundId` nullable, `awardId` nullable.
- `type` enum (`AWARD_WIN`, future types).
- `points` integer; for award wins must be non-negative; ledger rows are append-only.
- `idempotencyKey` unique, not null (e.g., `award-win:{roundId}:{membershipId}`).
- `description`, `createdAt`.
- Indexes: `(organizationId, membershipId)`, `(organizationId, createdAt)`.
- Award points uniqueness prevents double payment.

### Notification
- `id` UUID PK.
- `organizationId` nullable (platform notifications possible), `userId` FK.
- `type`, `title`, `body`, `data` JSONB (safe metadata).
- `readAt` nullable, `createdAt`.
- Indexes: `(userId, readAt, createdAt)`, `(organizationId, userId)`.

### AuditLog
- `id` UUID PK.
- `organizationId` nullable, `actorUserId` nullable, `actorMembershipId` nullable.
- `action`, `entityType`, `entityId`, `metadata` JSONB (redacted), `requestId`, `ipAddress`.
- `createdAt`.
- Indexes: `(organizationId, createdAt)`, `(actorUserId, createdAt)`, `(entityType, entityId)`.
- Append-only; no update/delete APIs.

### OutboxEvent
- `id` UUID PK.
- `organizationId` nullable, `aggregateType`, `aggregateId`.
- `eventType`, `payload` JSONB.
- `status` enum: `PENDING`, `PROCESSING`, `PROCESSED`, `FAILED`, `DEAD_LETTER`.
- `attempts` integer default 0, `availableAt`, `lockedAt`, `lockedBy`, `lastError`, `processedAt`.
- `createdAt`, `updatedAt`.
- Indexes: `(status, availableAt)`, `(organizationId, createdAt)`, `(eventType)`.
- Claim with `FOR UPDATE SKIP LOCKED` to avoid duplicate concurrent processing.

## State Machines

### VotingRound
```text
DRAFT → NOMINATIONS_OPEN → NOMINATIONS_CLOSED → VOTING_OPEN → VOTING_CLOSED → FINALIZED
   └──────────────────────────────────────────────────────────────→ CANCELLED
```

Transitions require authorized roles and valid timestamps. Finalized rounds are immutable.

### Nomination
```text
PENDING → APPROVED
PENDING → REJECTED
PENDING/APPROVED → WITHDRAWN (before voting finalization)
```

Only `APPROVED` nominations can receive votes.

## Transaction Boundaries

Use a database transaction for:
- Registration and initial session creation.
- Creating an organization with the owner membership.
- Membership role/status changes and ownership transfer.
- Creating/approving/rejecting nominations with outbox events.
- Opening/closing voting rounds.
- Casting a vote with duplicate/self-vote/window checks and outbox event.
- Finalizing results, creating winner rows, awarding points, audit logs, and outbox events.
- Marking notifications read where state transitions must be atomic.

## Row Level Security Consideration

Application-level tenant scoping, guards, and composite constraints are the primary defense. PostgreSQL Row Level Security can be added as defense-in-depth once connection/session context handling is mature; it must not replace explicit organization-scoped queries and authorization tests. If enabled, document session variables, policy definitions, and migration/runtime behavior in an ADR.

## Index and Query Strategy

Frequently accessed paths:
- Membership lookup by user + organization + active status.
- Organization member listing and role filtering.
- Active rounds by organization and status.
- Nominations by round and status.
- Vote tallies by round/nomination.
- Unread notifications by user.
- Pending outbox events by status/available time.
- Leaderboard sums by organization/membership.

Add indexes only for observed query paths and verify with `EXPLAIN` during load/performance testing. Avoid N+1 queries with Prisma includes/selects and aggregation queries.
