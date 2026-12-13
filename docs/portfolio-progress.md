# CourtPilot portfolio progress

## Weeks 5–6 and v1.0.0

| Item | Status | Verification |
| --- | --- | --- |
| VNPay sandbox merchant and IPN | Blocked on prerequisites | The HTTPS hostname and sandbox merchant are pending. The ingress admits the IPN and browser return routes and rejects unsigned or disallowed requests in CI. A genuine provider IPN is required before release. |
| Correlation, readiness and metrics | Verified | GitHub-hosted Compose drill returned readiness 200, 503 during a PostgreSQL stop, and 200 after recovery. A private Prometheus scrape verified the HTTP, pool, booking, IPN and stock metrics. |
| k6 benchmark and SQL assertions | Verified | [Benchmark report](reports/2026-12-13-benchmark.md) records 21 runs, zero unexpected results, zero deadlocks and the verified booking, receipt and stock invariants. |
| README, license, CV and interview material | Complete | Repository README, MIT source license, changelog, [CV bullets and interview notes](portfolio.md) are prepared. |
| Screenshots and video | Verified | Four synthetic screenshots and a playable 192-second, 1366 × 768 WebM are in the [portfolio CI artifact](https://github.com/hung-it/CourtPilot/actions/runs/49106550938). |
| v1.0.0 | Pending | Require the sandbox gate, PR review, and green CI on the exact main SHA. |

All seven jobs and CourtPilot Gate passed on PR head `cfdeb51`. That run
includes the video, disposable database reporting drill and sandbox ingress
checks. [GitHub verification](https://github.com/hung-it/CourtPilot/actions/runs/49106550938)

The follow-up isolates the database of each H2 test context so one context's
schema cleanup cannot affect another suite. The PostgreSQL verification and
release gate still run on every candidate.

## Weeks 1–4 verification

Scope: POS checkout handoff and roadmap weeks 3–4. Baseline: `6355e63`.
VNPay acceptance uses signed fixtures on PostgreSQL. GitHub target: a PR ready for review with required checks on `main`.

| Item | Status | Acceptance and evidence |
| --- | --- | --- |
| POS to checkout | Verified locally | Test failed on the old panel and passed with the handoff fix at `f275b5a`. Delayed active list, failed preview and retry preserve one POS POST. All seven browser suites passed locally. |
| W3 Maven and acceptance CI | Verified | Java 17 and independent PostgreSQL 15 databases. 871 regression tests and 29 HTTP acceptance tests passed. |
| W3 Surefire guard | Verified | The isolated Booking failure passed through to the required check. See the negative verification below. |
| W3 Node, builds and browser CI | Verified | Both React builds, 50 Node tests and all seven browser fixture suites passed in GitHub Actions. |
| W3 Compose smoke | Verified | Built all three images on a new volume. Both proxy logins passed. Three bookings settled, two receipts added after concurrent retries and stock remained consistent. |
| W3 Secret and dependency scans | Verified | Git history and OSV scans passed locally and in GitHub Actions. Exact exceptions are listed below. |
| W3 PR template and protection | Verified | The [PR template](../.github/pull_request_template.md) is included. The [active ruleset](https://github.com/hung-it/CourtPilot/rules/28372320) requires a PR and a passing `CourtPilot Gate` from GitHub Actions against current `main`. |
| W4 Transaction and SQL audit | Verified | See the [transaction audit](architecture.md#transaction-audit-evidence) and the database lifecycle run. Slot and gateway keys are unique, payment target and stock constraints are validated, and the drill records the actual query plans. |
| W4 Migration and restore | Verified | PostgreSQL 15 fresh bootstrap, populated upgrade, repeat run, collision rejection and restore passed locally and in GitHub Actions. |
| W4 Architecture and ADRs | Done | [Architecture](architecture.md) includes the runtime diagram, ERD, two sequences and four decisions. |
| W4 API contract | Verified | [API contract](api-contract.md), generated OpenAPI and HTTP assertions passed in `FeatureAcceptanceTest`. |
| Candidate acceptance | Verified | All six jobs and the aggregate gate passed on `5d33165`. No reproducible business defect remains in the covered scenarios. |

Last verified baseline: [week 1–2 report](reports/2026-11-30-regression.md).

Candidate: [PR #1](https://github.com/hung-it/CourtPilot/pull/1).
Job results and artifacts are recorded in [GitHub Actions run 46366021799](https://github.com/hung-it/CourtPilot/actions/runs/46366021799).

## Regression evidence

- The [negative CI run](https://github.com/hung-it/CourtPilot/actions/runs/46365763639)
  ran 72 regression suites. One deliberately wrong concurrent Booking assertion
  failed, as did `CourtPilot Gate`. The other five jobs passed. The
  [temporary PR](https://github.com/hung-it/CourtPilot/pull/2) was closed.
- The December 1 seed fixture reproduced the old month-count failure. The
  revised check counts the 12 months of historical cash invoices independently
  of current demo drafts and provider fixtures.
- On the representative database, PostgreSQL used `uq_transaction_id` for
  gateway lookup and chose sequential scans for the small booking-detail and
  in-stock catalog samples. Live constraint checks verified the unique slot index.
- GitHub Maven jobs verify checksums against the documented
  [Google-hosted Maven Central mirror](https://docs.cloud.google.com/docs/buildpacks/java#google-cloud-hosted-maven-central-mirror)
  following repeated HTTP 429 responses from the primary endpoint.
- VNPay acceptance passed with signed fixtures on real PostgreSQL. A live
  VNPay sandbox transaction is still unverified.

## Security decisions

The Maven scan identified high and critical findings in the older
dependency graph. The candidate updates Spring Boot within the 3.x line,
Springdoc, Tomcat, Jackson and PostgreSQL JDBC while retaining Java 17.
The npm lockfile updates the affected redirect dependency.
[Spring Boot 3.5.16 release notes](https://spring.io/blog/2026/06/25/spring-boot-3-5-16-available-now/)

Two findings in Spring MVC 6.2.19 require features absent from the
application: XSLT views and server-sent event fragment rendering. The gate
records both exact advisory IDs and invalidates the exceptions if related
features appear in backend source. Spring Boot 3.5.16 is the last OSS
release in its line. A future major upgrade is tracked as a dependency
lifecycle decision.
