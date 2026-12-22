# Docker Setup

## Services

The development stack is defined in the root `docker-compose.yml`:

| Service | Image / Build | Ports (dev) | Persistent volume | Purpose |
| --- | --- | --- | --- | --- |
| `postgres` | `postgres:16-alpine` | `${POSTGRES_PORT:-5432}` | `postgres_data` | Authoritative database |
| `redis` | `redis:7-alpine` | `${REDIS_PORT:-6379}` | `redis_data` | Cache, queues, rate limits, socket adapter |
| `api` | `apps/api/Dockerfile` | `${API_PORT:-4000}` | none | NestJS REST + WebSocket API |
| `web` | `apps/web/Dockerfile` | `${WEB_PORT:-3000}` | none | Next.js frontend |

Development Compose publishes database and Redis ports for local tooling. The production overlay (`docker-compose.prod.yml`) removes those host port mappings and adds Nginx on ports 80/443.

## Architecture and Networking

- All services attach to the internal bridge network `office-drama-network`.
- The API connects to PostgreSQL at `postgres:5432` and Redis at `redis:6379`.
- PostgreSQL and Redis are not publicly exposed in production.
- The API depends on healthy PostgreSQL and Redis; the web app depends on a healthy API.
- Health checks:
  - PostgreSQL: `pg_isready`.
  - Redis: `redis-cli ping`.
  - API: HTTP check against `/api/v1/health`.
  - Web: HTTP check against `/`.
- Restart policy is `unless-stopped` in development and `always` in production.

## Running Locally

```bash
cp .env.example .env
pnpm install
docker compose up -d postgres redis
pnpm prisma:generate
pnpm prisma:validate
pnpm dev
```

Run the full container stack:

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f api
```

Stop services:

```bash
docker compose down
```

Remove persisted data only when intentionally resetting the environment:

```bash
docker compose down -v
```

> Warning: `-v` permanently deletes the PostgreSQL and Redis volumes.

## Production Images

Both Dockerfiles use multi-stage builds:
1. Base image with Corepack/pnpm.
2. Dependency installation layer.
3. Build stage compiling the app.
4. Minimal runtime stage with a non-root user (`nestjs`/`nextjs`).

Runtime images do not contain source credentials or development secrets. Environment variables are injected at deployment time. PostgreSQL and Redis remain internal services.

## Nginx

`infrastructure/nginx/nginx.conf` provides:
- Reverse proxy for `/api` to the NestJS API.
- WebSocket proxy for `/socket.io` with upgrade headers.
- Proxy for `/` to the Next.js web app.
- Security headers and request size limits.
- TLS configuration hooks for mounted certificates.
- A `/health` endpoint for container checks.

Mount certificates in production at `infrastructure/nginx/certs` (never commit private keys). Replace the example certificate paths with real deployment paths before enabling TLS.

## Environment Configuration

Use `.env.example` as documentation of required variables. Local `.env` files are ignored by git. Production secrets should be injected via a secret manager or deployment platform, not baked into images or committed.

Key variables:
- `DATABASE_URL`, `REDIS_URL`.
- `JWT_ACCESS_SECRET`, `CSRF_SECRET`, token TTLs, cookie settings.
- `CORS_ORIGIN`, `API_URL`, `WEB_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`.
- Mail transport settings.
- BullMQ/outbox settings.

## Troubleshooting

- **API restarts on startup:** check `docker compose logs api`; likely invalid environment validation or database not ready.
- **Port conflict:** adjust `API_PORT`, `WEB_PORT`, `POSTGRES_PORT`, or `REDIS_PORT` in `.env`.
- **Prisma connection refused:** ensure the API/CLI uses the right host (`localhost` from host machine, `postgres` inside Compose).
- **Health check failing:** verify the service is listening on `0.0.0.0` inside the container and the health endpoint path is correct.
- **Data reset:** do not delete volumes unless data loss is intended; back up first.
