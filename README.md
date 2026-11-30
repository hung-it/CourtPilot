# CourtPilot

Java 17 / Spring Boot 3.2.5, PostgreSQL 15, React 18 / Vite. Booking, payments, POS, checkout, inventory, promotions and reporting; ADMIN / STAFF / CUSTOMER roles.

## Run on a new machine

Requires Docker Desktop and Compose. From a fresh checkout, copy `.env.example`
to `.env`. Set `DB_PASSWORD` to a local database password and `JWT_SECRET` to a
separate Base64-encoded random key. This PowerShell example creates both values
without printing them:

```powershell
if (Test-Path .env) { throw 'An .env file already exists. Update it in place.' }
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    Get-Content .env.example | ForEach-Object {
        if ($_ -match '^(DB_PASSWORD|JWT_SECRET)=$') {
            $key = $Matches[1]
            $bytes = New-Object byte[] 32
            $rng.GetBytes($bytes)
            "$key=$([Convert]::ToBase64String($bytes))"
        } else { $_ }
    } | Set-Content .env -Encoding ascii
} finally { $rng.Dispose() }
docker compose config --quiet
docker compose up -d --build
```

- Admin: http://localhost:5173
- Customer: http://localhost:5174
- Backend: http://localhost:8080/api/health
- Docker PostgreSQL host port: 5433.

The `courtpilot` project creates its own PostgreSQL volume and binds all published
ports to loopback. A fresh volume loads synthetic fixtures. The demo needs
ports 5433, 8080, 5173 and 5174 available. For an existing CourtPilot volume,
use the database password established when that volume was initialized.

Demo accounts are listed in [Demo data](docs/DEMO-DATA.md). To check and upgrade
an existing CourtPilot volume with a backup first:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-shared-docker.ps1
```

Both frontends proxy requests to the same backend. See the [Docker guide](docs/SHARED-DOCKER.md) for volume and upgrade details.

## Creating branches and multiple courts

In Admin → Sân cầu → Thêm sân, choose a district (or “Thêm quận / huyện mới”), an existing branch or “Tạo chi nhánh mới”, and the court quantity. New districts are saved with their first branch and become available in subsequent dropdowns; matching ignores case, repeated spaces and the Quận/Huyện prefix. New branches start at Court 01; existing branches append after their highest active court number. Type, status and initial price apply to the whole batch and can then be edited per court.

ADMIN-only `POST /api/admin/courts/batch` accepts `branchId` (existing branch), or a null `branchId` with `branchName`, `district`, and `address` (new branch), plus `courtCount`, `type`, `status`, and `basePrice`. A new branch can introduce a district; existing branch location is canonical. The response is the created court list (201). Branch creation and all courts commit together or roll back together. Each request supports 1–1,000 courts; a branch has no fixed court-count limit. Names use `<branch name> · Sân 01`, and global court codes are allocated automatically.

## Native development

Requires JDK 17+, Maven and an upgraded PostgreSQL schema. Set `DB_PASSWORD`
and `JWT_SECRET` in the process environment, and set `DB_URL` and `DB_USER` if
your PostgreSQL target differs from the defaults in `application.yml`. Maven
does not load the Compose `.env` file:

```powershell
mvn -f backend/pom.xml spring-boot:run
npm --prefix web-admin ci
npm --prefix web-app ci
```

Run each frontend in a separate terminal with npm --prefix web-admin run dev and npm --prefix web-app run dev. Both proxy /api to backend 8080; BCM_API_PROXY_TARGET overrides it.

## Documentation

| Topic | Source |
|---|---|
| Database setup / upgrades | [DB guide](db/README.md), [database design](docs/database.md) |
| Docker / demo | [Shared Docker](docs/SHARED-DOCKER.md), [demo data](docs/DEMO-DATA.md) |
| Backend rules | [Booking and payment rules](docs/business-rules.md), [access matrix](docs/access-matrix.md) |
| Architecture and API | [Architecture and ADRs](docs/architecture.md), [API contract](docs/api-contract.md) |
| Payments / invoices | [Payment flow](docs/payment-invoice-flow.md) |
| Promotions | [Promotions](docs/promotions.md) |
| Suppliers / inventory | [Import logic](docs/SUPPLIER_IMPORT_LOGIC.md) |
| Business diagrams | [Use cases](docs/usecase.md), [activities](docs/activity.md), [sequences](docs/sequence.md) |
| Verification | [Testing commands](docs/testing.md), [portfolio progress](docs/portfolio-progress.md) |
| Fixed P1/P2/frontend issues and remaining work | [Fix summary, 11-12 November 2026](docs/tong-hop-loi-da-sua-2026-11-11-den-12.md) |

Source code and SQL schema take precedence over historical design descriptions. Do not commit secrets, database dumps or test logs.

## Security

Use the seeded accounts only with the local demo. Keep credentials in the
ignored `.env` file or the process environment. Share a redacted description
with the maintainer privately if you find a security issue.
[Repository security review](docs/reports/portfolio-security.md)
