# Portfolio regression baseline · 2026-11-30

Verification ran on Windows 11 with Docker Engine 29.8.1, Compose 5.5.1,
PostgreSQL 15.19, Maven 3.9.9 and host JDK 21.0.12.1. The Docker backend ran
on JDK 17.0.21.1. Frontend checks used Node 24.11.0, npm 11.6.1, Playwright
1.58.2 and Edge 158.0.4370.45.

## PostgreSQL and HTTP

| Check | Code SHA | Pass | Fail or error | Skip |
| --- | --- | ---: | ---: | ---: |
| Maven regression and package | `71c9891` | 871 | 0 | 0 |
| HTTP acceptance with PostgreSQL | `71c9891` | 28 | 0 | 0 |
| Booking concurrency, three fresh Maven invocations | `58b0d35` | 9 per run | 0 | 0 |
| Payment callback concurrency, same three invocations | `58b0d35` | 13 per run | 0 | 0 |

Counts are from separate Surefire report snapshots. The targeted runs
contain no passing-after-retry entries. The full suite includes the
read-only PostgreSQL catalog test, which previously skipped because the
runner did not supply its DB variables. It checked 10 programs and 7
linked rules on the isolated test DB. Acceptance now creates its own
second customer for the negative booking ownership test. The invoice
analytics test checks both list and detail endpoints with real JWTs through
the Spring MVC filter chain in MockMvc.

Run from the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-p1.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-p1-acceptance.ps1
1..3 | ForEach-Object {
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-p1.ps1 -Tests 'BookingConcurrencyPostgresTest,PaymentCallbackConcurrencyPostgresTest'
    if ($LASTEXITCODE) { throw "Concurrency run $_ failed" }
}
```

Capture the `TEST-*.xml` files from `backend/target/surefire-reports` after
each run. For targeted results, select the two exact suite names because
Maven leaves reports for suites it did not run in that directory.

## Frontend

Both `npm ci` and production builds passed. The customer Node suite passed
50 of 50 cases. The seven browser suites used built frontends on the
documented test ports and intercepted API routes with local fixtures.

| Suite at `71c9891` | Result |
| --- | --- |
| Customer `p1-business` | Pass |
| Customer `p2-business` | Pass |
| Customer `browser-flow-fixes` | Pass |
| Admin `booking-fixes` | Pass |
| Admin `pos-customer-mode` | Fail |
| Admin `checkout-list` | Pass |
| Admin `revenue-invoices` | Pass |

After staff adds products to an existing booking, the checkout tab opens
with the bill panel closed. A separate fixture with the booking present in
the active checkout list confirmed the sale was recorded and the checkout
preview was requested. The [POS submission](../../web-admin/src/App.jsx#L233)
and [tab-change effect](../../web-admin/src/App.jsx#L299) both update the panel
state. The test remains active for the POS module owner.

Browser fixture changes preserved the assertions for the current branch
endpoint, inline editing and bill panels, abbreviated invoice IDs and
the counter receipt fields the backend accepts.

## Local demo

- Fresh checkout at `ff7d3ab` built and booted on a new CourtPilot volume.
  PostgreSQL's live mount was `courtpilot_postgres_data`, and the health and
  both login routes worked through the alternate loopback ports documented
  in the [Docker guide](../SHARED-DOCKER.md).
- At `65c0914`, the shared Docker startup script backed up its own DB and
  started both proxies. ADMIN and CUSTOMER login passed. Backend logs
  contained neither the demo password nor a JWT. The runtime SQL check
  passed 8 cases and the simulated VNPay seed check passed 3.
- VNPay provider-side sandbox execution remains unverified. Callback
  acceptance and the payment race suites use signed local fixtures.

See the [business rules](../business-rules.md), [access matrix](../access-matrix.md)
and [repository security review](portfolio-security.md).
