# Changelog

## Unreleased · v1.0.0 candidate

- Document the CourtPilot booking, payment, POS and inventory flows and their
  PostgreSQL invariants.
- Fix the POS-to-checkout handoff and keep bill refresh read-only.
- Add a protected GitHub gate with PostgreSQL, HTTP, browser, Compose,
  dependency and database lifecycle checks.
- Add request correlation, private readiness and metrics, and a reproducible
  k6 workload with post-run database assertions.
- Provide a synthetic demo and an isolated VNPay sandbox runbook.

The release checklist and currently verified evidence are in
[portfolio progress](docs/portfolio-progress.md).
