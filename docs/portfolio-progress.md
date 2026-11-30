# CourtPilot portfolio progress

Scope: POS checkout handoff and roadmap weeks 3–4. Baseline: `6355e63`.
VNPay acceptance uses signed fixtures on PostgreSQL. GitHub target: a PR ready for review with required checks on `main`.

| Item | Status | Acceptance and evidence |
| --- | --- | --- |
| POS to checkout | Verified locally | Test failed on the old panel and passed with the handoff fix at `f275b5a`. Delayed active list, failed preview and retry preserve one POS POST. All seven browser suites passed locally. |
| W3 Maven and acceptance CI | In progress | Java 17 and independent PostgreSQL 15 databases. Both HTTP acceptance suites passed in run `46364729821`. |
| W3 Surefire guard | Todo | Fresh mandatory reports, zero skipped cases, and red-check evidence. |
| W3 Node, builds and browser CI | Todo | Both builds, Node tests and all seven browser suites pass. |
| W3 Compose smoke | Verified | Built all three images on a new volume. Both proxy logins passed. Three bookings settled, two receipts added after concurrent retries and stock remained consistent. |
| W3 Secret and dependency scans | Verified | Git history and OSV scans passed locally and in GitHub Actions. Exact exceptions are listed below. |
| W3 PR template and protection | Todo | Required `CourtPilot Gate` verified on `main`. |
| W4 Transaction and SQL audit | Todo | Booking, payments, POS, stock, revenue and authorization evidence. |
| W4 Migration and restore | Verified | PostgreSQL 15 fresh bootstrap, populated upgrade, repeat run, collision rejection and restore passed locally and in GitHub Actions. |
| W4 Architecture and ADRs | Done | [Architecture](architecture.md) includes the runtime diagram, ERD, two sequences and four decisions. |
| W4 API contract | Verified | [API contract](api-contract.md), generated OpenAPI and HTTP assertions passed in `FeatureAcceptanceTest`. |
| Candidate acceptance | Todo | All required checks and no known reproducible business defect in scope. |

Last verified baseline: [week 1–2 report](reports/2026-11-30-regression.md).

Candidate: [PR #1](https://github.com/hung-it/CourtPilot/pull/1).
Accepted stages are recorded in [GitHub Actions run 46364729821](https://github.com/hung-it/CourtPilot/actions/runs/46364729821).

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
