# CourtPilot portfolio

CourtPilot is a team project. My Booking Engine contribution covers slot
reservation, concurrency, expiration and payment lifecycle integration.
The POS, inventory, revenue and account modules were developed as part of
the team project. The [progress file](portfolio-progress.md) links the
shared verification and distinguishes fixture results from live VNPay.

## CV bullets

- Implemented a transaction-safe Java booking workflow using deterministic
  PostgreSQL row locks and a unique slot constraint. Added regression tests
  for double booking and atomic multi-court rollback.
- Integrated signed VNPay callback handling with exact amount verification,
  idempotent settlement and expiration-race regression tests on PostgreSQL.
- Fixed the POS-to-checkout handoff and verified that bill preview retries
  preserve the original POS sale. Exercised receipt and stock invariants in
  a clean Docker Compose environment.
- Added a required GitHub Actions gate for integration, browser, security
  and database recovery checks. Verified that an intentionally failed
  Booking assertion blocks the gate.

Use only measured benchmark figures and the tested environment when adding
numbers to these bullets. [Verification links](portfolio-progress.md)

## Demo sequence

The Compose demo job can capture screenshots and a captioned WebM of the
customer catalog, a live HTTP slot race, the POS-to-checkout bill and the
Prometheus target. It runs against a fresh database with synthetic data.
The recording uses two simultaneous booking requests and checks for
exactly one `201` and one `409` before showing the result.
[Verified video and four screenshots](https://github.com/hung-it/CourtPilot/actions/runs/49106550938)

Run **CourtPilot CI** manually with **Record the captioned portfolio video and
screenshots** to refresh the artifact. To record from a local checkout with
Docker and Node on Windows:

```powershell
npm install --prefix .tools/portfolio-browser --no-save --package-lock=false --ignore-scripts playwright@1.58.2
node .tools/portfolio-browser/node_modules/playwright/cli.js install chromium
$env:NODE_PATH = (Resolve-Path .tools/portfolio-browser/node_modules).Path
$env:BCM_CAPTURE_PORTFOLIO = '1'
python scripts/ci/compose-smoke.py
```

The video and screenshots are written to `backend/target/portfolio`.

## Interview prompts

| Question | What to explain |
| --- | --- |
| Why a modular monolith? | The same PostgreSQL transaction can protect booking, receipt and inventory invariants. |
| Why lock court rows? | A missing booking detail cannot be row-locked. The persisted court supplies a stable lock target. |
| Why keep the unique index? | It independently enforces the slot tuple invariant at the database boundary. |
| What ordering prevents lock inversion? | Sort court IDs before acquiring locks, including multi-court requests in reversed input order. |
| What happens when one slot in a booking is taken? | The entire transaction rolls back. No header or partial reservation should survive. |
| How is a hold released? | Expiration rechecks the deadline under the booking lock and releases details atomically. |
| How do expiration and payment contend? | They take the same booking lock and recheck state before committing. |
| Which VNPay result settles an attempt? | A verified IPN with the correct merchant, reference, amount and success codes. |
| What does the return URL do? | It verifies browser display fields and redirects to the result page. |
| How are duplicate receipts prevented? | The locked payment state, canonical replay result and unique gateway transaction ID protect settlement. |
| What happens to a late receipt? | The documented reconciliation path preserves evidence while respecting the booking state and deadline. |
| What binds a checkout request to the current bill? | The client confirms the expected due amount and the backend re-evaluates it before settlement. |
| How do POS retries preserve stock? | An idempotency key binds the request to its persisted invoice. A conflicting payload is rejected. |
| Why distinguish hold fees and product dues? | Previously received court money is credited. Checkout only collects the remaining balance. |
| What protects a customer's booking? | The service resolves the authenticated customer and checks ownership at the write boundary. |
| Why test with PostgreSQL? | H2 and mocks cannot establish PostgreSQL locks, constraints and concurrency semantics. |
| How does CI ensure critical tests ran? | Mandatory Surefire reports are checked for presence and outcomes before the aggregate gate passes. |
| What did the migration drill prove? | Fresh, upgraded and restored copies boot. Business fingerprints and constraint checks verify preserved state. |
| How do you read the k6 results? | Separate expected conflicts from failures and report percentiles, workload, host resources and database assertions. |
| What is the difference between liveness and readiness? | Liveness answers whether the app process can serve HTTP. Readiness requires PostgreSQL connectivity as well. |

## Release checklist

1. Review PR #1 and confirm the required gate plus the live sandbox result.
   Check the current tree and history for secrets and real customer data.
   Confirm which assets can be redistributed and retain attribution.
2. Merge through the protected branch. Check GitHub Actions on the exact
   `main` commit, then run a fresh-clone demo and verify the sandbox IPN on
   that version.
3. Create the annotated `v1.0.0` tag on the verified commit. Publish the
   release with checks, known limitations, the synthetic demo and the
   redacted benchmark and recovery evidence. Update the progress file.
