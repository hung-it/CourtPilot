# Shared Docker / local development

## New machine

Create `.env` as shown in the [README](../README.md), then run
`docker compose up -d --build` from the repository root. The Compose project
is `courtpilot`. It uses `courtpilot_postgres_data` and publishes the Nginx
frontends on 5173/5174, the API on 8080 and PostgreSQL on 5433, all on loopback.
A fresh volume loads the [demo data](DEMO-DATA.md).

Both web apps use the same backend/database. Walk-in POS profiles have no login.

## Existing development database

`scripts/start-shared-docker.ps1` starts PostgreSQL, captures a backup in `backups/`, applies the retained upgrades and runs the read-only runtime invariant checks. It builds the backend and both nginx frontends in Docker and checks API access through ports 5173/5174. It preserves the existing PostgreSQL volume and targets `badminton_court_db`. Unsupported payment history, duplicate emails or invalid financial snapshots stop startup for review.

The retained upgrades are booking-ux-upgrade.sql, product-promotions-upgrade.sql, court-promotions-upgrade.sql and email-identity-upgrade.sql. SQL init mounts only execute on fresh volumes. Do not reset a volume to repair an upgrade failure.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-shared-docker.ps1
```

The script addresses PostgreSQL through the `courtpilot` Compose project. The
original BCM project and its volume are separate. If BCM is running on the
same host ports, save this override as `.tools/compose-ports.yml`:

```yaml
services:
  postgres:
    ports: !override ["127.0.0.1:15433:5432"]
  backend:
    ports: !override ["127.0.0.1:18082:8080"]
  web-admin:
    ports: !override ["127.0.0.1:15183:80"]
  web-user:
    ports: !override ["127.0.0.1:15184:80"]
```

On Windows, run the demo with the override loaded for the current shell:

```powershell
$env:COMPOSE_FILE = 'docker-compose.yml;.tools/compose-ports.yml'
docker compose up -d --build
```

Use ports 15183 and 15184 for the browser demo. Regression and acceptance use
their own test containers.

## Native tools

- scripts/start-backend.ps1: Maven with the local Spring profile; configure its datasource first.
- scripts/start-frontend.ps1: native web-admin Vite.
- scripts/start-local-db.ps1 / stop-local-db.ps1: optional portable PostgreSQL in .tools, separate from Docker.
- Regression / acceptance / demo-seed runners: [testing](testing.md).

Check http://localhost:5173/api/health and http://localhost:5174/api/health and verify both apps show the intended data. Build commands and native prerequisites: [project README](../README.md).
