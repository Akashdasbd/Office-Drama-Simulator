# ADR 0003: Transactional Outbox and Idempotency

## Status
Accepted

## Context
Notifications, leaderboard updates, winner announcements, and queue jobs must react to business changes without losing events when Redis or a process fails. Publishing directly after a database commit risks lost events; publishing before commit risks events for rolled-back data.

## Decision
Persist domain changes and an `OutboxEvent` in the same PostgreSQL transaction. An outbox processor claims events using `FOR UPDATE SKIP LOCKED`/leases, dispatches them to handlers or queues, and updates status. Events have unique IDs used as idempotency keys; handlers and point transactions enforce uniqueness. Failures use bounded retries with backoff, then transition to dead-letter for operations review.

## Consequences
- Reliable at-least-once delivery with idempotent consumers.
- Some processing latency and additional database write load.
- Requires monitoring for backlog/dead-letter events and operational replay procedures.
- Scheduled jobs are convenience triggers only; business rules re-check database state at execution time.
