# CourtPilot benchmark for 2026-12-13

GitHub-hosted Ubuntu 24.04 workflow on PR head `8c6b9c9` and tested merge SHA
`bb4e70c50736c282d16da01ee38e2ea65dd8c307`. The Docker engine exposed 4 CPUs and 15,701 MiB
of memory. PostgreSQL 15.20, Java 17.0.21.1,
and `grafana/k6:2.4.0`. The database, credentials and test transactions were synthetic.
[Workflow and raw JSON artifact](https://github.com/hung-it/CourtPilot/actions/runs/49105432224)

Run `python scripts/ci/benchmark.py` from a clean checkout with Docker Compose.
The script warms the catalog and creates one warm-up booking before timing.
The named Compose project and volume are disposable. Workloads use their own
slots, payment attempts and stock items. The reporting test increases paid
retail rows from 65 to 650 and keeps the same query and client count.

| Workload | Run | Clients | Requests | Accepted / conflicts / replays | p50 ms | p95 ms | p99 ms | RPS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| same slot | 1 | 20 | 20 | 1 / 19 / 0 | 211.10 | 291.70 | 299.02 | 60.10 |
| independent slots | 1 | 1 | 100 | 100 / 0 / 0 | 12.50 | 20.51 | 23.89 | 72.12 |
| reversed courts | 1 | 10 | 10 | 1 / 9 / 0 | 57.29 | 78.07 | 80.06 | 120.43 |
| ipn replay | 1 | 10 | 10 | 1 / 0 / 9 | 40.52 | 47.35 | 48.41 | 197.80 |
| last stock | 1 | 2 | 2 | 1 / 1 / 0 | 116.78 | 118.55 | 118.71 | 16.66 |
| same slot | 2 | 50 | 50 | 1 / 49 / 0 | 181.23 | 283.78 | 290.67 | 169.05 |
| independent slots | 2 | 10 | 100 | 100 / 0 / 0 | 53.29 | 97.17 | 113.28 | 176.79 |
| reversed courts | 2 | 25 | 25 | 1 / 24 / 0 | 91.35 | 136.61 | 140.05 | 175.32 |
| ipn replay | 2 | 50 | 50 | 1 / 0 / 49 | 75.15 | 110.39 | 114.14 | 424.64 |
| last stock | 2 | 2 | 2 | 1 / 1 / 0 | 23.81 | 24.57 | 24.64 | 77.49 |
| same slot | 3 | 50 | 50 | 1 / 49 / 0 | 148.80 | 270.66 | 277.14 | 177.80 |
| independent slots | 3 | 25 | 100 | 100 / 0 / 0 | 97.84 | 161.07 | 167.50 | 235.47 |
| reversed courts | 3 | 50 | 50 | 1 / 49 / 0 | 163.05 | 257.26 | 265.23 | 185.53 |
| ipn replay | 3 | 100 | 100 | 1 / 0 / 99 | 118.15 | 172.78 | 183.57 | 515.33 |
| last stock | 3 | 2 | 2 | 1 / 1 / 0 | 22.10 | 22.92 | 22.99 | 83.15 |
| revenue 1x | 1 | 5 | 30 | 30 / 0 / 0 | 50.79 | 77.68 | 86.52 | 97.04 |
| revenue 1x | 2 | 5 | 30 | 30 / 0 / 0 | 46.16 | 59.27 | 60.79 | 102.77 |
| revenue 1x | 3 | 5 | 30 | 30 / 0 / 0 | 41.10 | 66.91 | 68.05 | 110.70 |
| revenue 10x | 1 | 5 | 30 | 30 / 0 / 0 | 285.71 | 388.66 | 454.01 | 16.91 |
| revenue 10x | 2 | 5 | 30 | 30 / 0 / 0 | 231.26 | 322.37 | 333.29 | 19.80 |
| revenue 10x | 3 | 5 | 30 | 30 / 0 / 0 | 234.12 | 302.00 | 310.51 | 19.67 |

All runs had zero unexpected results. Each same-slot and reversed-court
race committed exactly one booking. All 300 independent bookings committed.
Every IPN workload settled one matching receipt, and each last-stock race
left zero stock with one invoice and one receipt. PostgreSQL reported zero
deadlocks. The readiness drill returned 200, then 503 while PostgreSQL was
stopped, and 200 after recovery. The management scrape confirmed the HTTP,
pool, booking, IPN and POS metrics.

At five clients, reporting p95 was 59–78 ms at 1× and 302–389 ms at 10×. This is a
baseline for the detailed annual report, measured on a shared runner and
with a small synthetic dataset. PostgreSQL used a sequential scan for the
sample paid-invoice query and returned 750 rows in 0.237 ms. That query
alone is too short to explain the measured endpoint latency. The report
implementation and its other queries need profiling before choosing an
optimization.
