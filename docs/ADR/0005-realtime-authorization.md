# ADR 0005: Realtime Authorization

## Status
Accepted

## Context
Socket.IO broadcasts voting activity, leaderboard changes, notifications, and winner announcements. Real-time channels are a common source of tenant and private-data leakage, especially when clients can request arbitrary room names.

## Decision
Authenticate every socket connection with a valid access token. Before joining any organization or user room, verify the membership belongs to the authenticated user and is active. Derive room names server-side from authenticated context; never trust client-provided room identifiers without authorization. Broadcast safe projections only (no voter identity, emails, private moderation notes, or cross-organization data). Use a Redis adapter for multi-instance Socket.IO consistency and test cross-tenant room isolation.

## Consequences
- Room subscriptions require an async authorization step on connect/join.
- Payload contracts must be explicitly designed as public/safe projections.
- Multi-instance deployments depend on Redis availability for message fan-out; Redis outage degrades realtime updates without losing persisted data.
