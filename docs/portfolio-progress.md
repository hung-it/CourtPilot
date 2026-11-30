# CourtPilot portfolio progress

Scope: POS checkout handoff and roadmap weeks 3–4. Baseline: `6355e63`.
VNPay acceptance uses signed fixtures on PostgreSQL. GitHub target: a reviewed-ready PR with required checks on `main`.

| Item | Status | Acceptance and evidence |
| --- | --- | --- |
| POS to checkout | In progress | Existing browser regression reproduces the panel loss. Saved sale opens the right bill and preview retry performs only GET. |
| W3 Maven and acceptance CI | Todo | GitHub-hosted Java 17 and independent PostgreSQL 15 databases. |
| W3 Surefire guard | Todo | Fresh mandatory reports, zero skipped cases, and red-check evidence. |
| W3 Node, builds and browser CI | Todo | Both builds, Node tests and all seven browser suites pass. |
| W3 Compose smoke | Todo | Three images, new volume, proxy logins and receipt, checkout and stock assertions. |
| W3 Secret and dependency scans | Todo | Redacted secret scan and reviewed Maven/npm findings. |
| W3 PR template and protection | Todo | Required `CourtPilot Gate` verified on `main`. |
| W4 Transaction and SQL audit | Todo | Booking, payments, POS, stock, revenue and authorization evidence. |
| W4 Migration and restore | Todo | Manifest, fresh boot, populated upgrade, repeat and restore evidence. |
| W4 Architecture and ADRs | Todo | Architecture, ERD, sequences and four decision records. |
| W4 API contract | Todo | Generated OpenAPI and HTTP assertions for the main operations. |
| Candidate acceptance | Todo | All required checks and no known reproducible business defect in scope. |

Last verified baseline: [week 1–2 report](reports/2026-11-30-regression.md).
