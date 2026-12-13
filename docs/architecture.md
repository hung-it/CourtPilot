# CourtPilot architecture and decisions

## Runtime

```mermaid
flowchart LR
    Customer[Customer browser] --> CustomerWeb[Customer Nginx and React]
    Staff[Staff browser] --> AdminWeb[Admin Nginx and React]
    CustomerWeb -->|/api| Backend[Spring MVC and Security]
    AdminWeb -->|/api| Backend
    VNPay -->|signed IPN| Backend
    Backend --> Services[Transactional application services]
    Services --> PostgreSQL[(PostgreSQL 15)]
```

```mermaid
erDiagram
    CUSTOMERS ||--o{ BOOKINGS : places
    BOOKINGS ||--o{ BOOKING_DETAILS : reserves
    COURTS ||--o{ BOOKING_DETAILS : identifies
    TIME_SLOTS ||--o{ BOOKING_DETAILS : defines
    BOOKINGS o|--o{ PAYMENT_TRANSACTIONS : receives
    INVOICES o|--o{ PAYMENT_TRANSACTIONS : receives
    BOOKINGS o|--o{ INVOICES : bills
    INVOICES ||--o{ INVOICE_DETAILS : snapshots
    PRODUCTS ||--o{ INVOICE_DETAILS : identifies
    IMPORT_ORDERS ||--o{ IMPORT_ORDER_DETAILS : contains
    PRODUCTS ||--o{ IMPORT_ORDER_DETAILS : replenishes
```

Each payment row references exactly one booking or invoice.

## ADR-001 — Keep slot reservation in PostgreSQL

The existing booking transaction locks courts in deterministic order, then
rechecks occupancy and writes the header and details atomically. The
`uq_booking_slot` index is the database backstop. Same-slot conflicts return
409 and a failed multi-court booking leaves no partial reservation.
Deterministic database locks also allow independent slots to succeed.

## ADR-002 — Settle the signed IPN in one locked transaction

The IPN verifies the attempt, signature and amount. Settlement and expiration
take the Booking lock. Settlement then locks Payment, checks the current
state, and commits the receipt and booking status together. The gateway
transaction ID is unique. Exact replays return the existing acknowledgment.
Late verified receipts follow the reconciliation path documented in
[business rules](business-rules.md).

```mermaid
sequenceDiagram
    Customer->>Booking: Submit court and slot
    Booking->>PostgreSQL: Lock courts, reserve details, commit
    Booking-->>Customer: PENDING booking
    VNPay->>Payment: Signed IPN
    Payment->>PostgreSQL: Lock booking, lock attempt, settle
    PostgreSQL-->>Payment: Commit payment and booking
    Payment-->>VNPay: RspCode and Message
```

## ADR-003 — Keep POS stock and checkout receipts consistent

A POS sale uses a request idempotency key and persists the quoted price
snapshots. Booking-linked goods are deducted while the draft is created.
Checkout verifies the court receipt, settles the unpaid balance and merges
the draft in the booking transaction. Checkout retries use the persisted
invoice. Draft cancellation restores the recorded stock movement once.
Import approval locks the order and records its stock receipt atomically.
Analytics reads stored snapshots.

```mermaid
sequenceDiagram
    Staff->>POS: Save items with booking ID and idempotency key
    POS->>PostgreSQL: Persist draft and stock movement
    POS-->>Staff: 201
    Staff->>Checkout: GET combined bill after the tab opens
    Checkout-->>Staff: Court receipt, total and outstanding amount
    Staff->>Checkout: Confirm outstanding amount
    Checkout->>PostgreSQL: Lock booking, settle invoice and complete booking
    Checkout-->>Staff: Final invoice
```

## ADR-004 — Keep versioned SQL and rehearse recovery

The release uses an ordered manifest and Hibernate schema validation.
Fresh bootstrap, existing-database upgrades and opt-in seeds have separate
entry points. The test drill restores a pre-upgrade archive into a disposable
database, applies the missing upgrade, compares monetary and inventory
fingerprints, then starts the application on both the upgraded and restored
copies. Recovery starts with a separately restored backup.
[Database runbook](../db/README.md)

## Transaction audit evidence

| Boundary | Invariant and verification |
| --- | --- |
| Booking service and expiration | [Slot and expiration rules](business-rules.md). See booking concurrency, hold and expiration suites in the [progress file](portfolio-progress.md). |
| IPN and checkout | One transaction ID, one settlement, checkout replay preserves the stored receipt. Payment callback and checkout receipt suites exercise races on PostgreSQL. The callback keeps the provider acknowledgment shape. |
| POS and inventory | Stock cannot go negative and import approval or cancellation applies the movement once. Voucher, checkout receipt and import-order suites exercise commit and rollback. |
| Analytics and authorization | Revenue agrees with invoice snapshots. HTTP acceptance checks owner and role restrictions. Domain and constraint failures map to the [documented HTTP errors](api-contract.md), including 409 for slot conflicts. |

The database lifecycle job checks live constraints and records `EXPLAIN (ANALYZE,
BUFFERS)` for slot tuple lookup, gateway transaction lookup and in-stock
goods on the synthetic dataset. Production throughput is measured separately.
