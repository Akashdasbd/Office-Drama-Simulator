# ADR 0002: PostgreSQL Tenancy and Constraints

## Status
Accepted

## Context
Multiple organizations share the same database. Cross-tenant leakage and invalid voting states are high-impact risks. Application checks alone can be bypassed by bugs, concurrency, or future code changes.

## Decision
Use shared-schema multi-tenancy with `organizationId` on tenant-owned tables. Enforce authorization in application guards/services and add database-level protections:
- Unique constraints for email, organization slug, membership, nomination per round, and vote per round.
- Check constraints for non-negative award points and valid round timing.
- Composite keys/foreign keys or trigger-backed validation where practical to ensure tenant-consistent references.
- Self-nomination and self-vote prevention in service transactions plus database-level trigger/constraint where practical.
- Transactional writes for critical operations; immutable votes/results/audit ledger.
- Consider Row Level Security as defense-in-depth after application tenant scoping is mature; do not use it as a substitute for guards and tests.

## Consequences
- Strong integrity and auditable data.
- Some constraints require raw SQL migrations/triggers beyond Prisma schema expressiveness.
- More thorough integration tests are required, especially with concurrent transactions and multi-organization users.
