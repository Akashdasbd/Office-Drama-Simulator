# Docker Infrastructure Notes

- Development Compose: root `docker-compose.yml`.
- Production overlay: root `docker-compose.prod.yml` (removes public DB/Redis ports and adds Nginx).
- Service Dockerfiles live with their apps: `apps/api/Dockerfile`, `apps/web/Dockerfile`.
- Persistent volumes: `office-drama-postgres-data`, `office-drama-redis-data`.
- Do not commit `.env` files or TLS private keys.
- Use `docker compose config` to validate environment interpolation before deployment.
