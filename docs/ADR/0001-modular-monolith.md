# ADR 0001: Modular Monolith Architecture

## Status
Accepted

## Context
Office Drama Simulator needs strong transactional integrity for voting, nominations, results, points, and outbox events, while remaining maintainable and operable by a small team. Microservices would introduce distributed transactions, network failure modes, and deployment overhead before scale requires them.

## Decision
Use a NestJS modular monolith with explicit module boundaries and layered responsibilities (presentation, application, domain, infrastructure where warranted). Modules communicate through exported application services/interfaces or domain events. Complex modules enforce transactions in PostgreSQL and persist outbox events alongside business changes.

## Consequences
- Simpler local development, deployment, and transactions.
- Clear paths for future extraction if a module needs independent scaling.
- Requires discipline to prevent cross-module repository access and controller business logic.
- Single process means a crash affects all modules, mitigated by health checks, restarts, and idempotent async processing.
