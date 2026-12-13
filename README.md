# CourtPilot · Badminton booking and POS

CourtPilot is a team-built badminton court management system. Customers
reserve courts and pay through VNPay Sandbox. Staff record POS sales and
settle bookings, while admins manage inventory and reconcile revenue.

- **Booking concurrency.** PostgreSQL court locks and a unique slot tuple
  serialize conflicting writes. A losing multi-court transaction returns 409
  and leaves no partial reservation.
- **Payment and checkout.** A signed VNPay IPN settles a payment attempt
  once. Checkout credits the court receipt, merges the POS draft and
  replays the saved invoice on retry.
- **Verification.** The required GitHub gate runs PostgreSQL regression,
  HTTP and browser acceptance, a clean Compose demo, dependency scans,
  database restore and k6 workloads. [Progress and evidence](docs/portfolio-progress.md)

Java 17 · Spring Boot 3.5.16 · PostgreSQL 15 · React 18 · Docker Compose.
The [architecture overview](docs/architecture.md) includes the ERD and
transaction sequences.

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

Try the [demo accounts](docs/DEMO-DATA.md) on a fresh volume. Open the
Customer court catalog, then use **Bán tại quầy** in Admin to add an item
to a seeded paid booking and open its combined bill in **Trả sân**.
For monitoring, start the `monitoring` profile and open
`http://localhost:9091/targets`. Application health uses `/api/health`.
Compose readiness checks PostgreSQL on the private management port.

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
| CV and technical demo | [Portfolio notes and release checklist](docs/portfolio.md) |
| Provider drill | [VNPay sandbox runbook](docs/vnpay-sandbox.md) |
| Fixed P1/P2/frontend issues and remaining work | [Fix summary, 11-12 November 2026](docs/tong-hop-loi-da-sua-2026-11-11-den-12.md) |

Source code and SQL schema take precedence over historical design descriptions. Do not commit secrets, database dumps or test logs.

## Security

Use the seeded accounts only with the local demo. Keep credentials in the
ignored `.env` file or the process environment. Share a redacted description
with the maintainer privately if you find a security issue.
[Repository security review](docs/reports/portfolio-security.md)

## Scope and credits

This team project ships a localhost demo with synthetic data. The portfolio
contribution documented here covers Booking Engine concurrency, payment
lifecycle integration and the engineering verification linked above. POS,
inventory, reporting and account management are team modules.

Java and frontend source contributed by the project team is under the
[MIT License](LICENSE). Dependencies and media retain their own terms.
[Court image provenance](web-app/public/assets/courts/credits.json)

Live VNPay verification requires a sandbox merchant and a registered HTTPS
IPN URL. Its status is tracked in the progress file.
