# Booking and payment rules

## Slot ownership

Each `booking_details` row reserves a court, date and time slot. Availability
comes from those rows. Creating a booking acquires database locks in a stable
order, checks availability again and writes the booking and its details in
one transaction. PostgreSQL's `uq_booking_slot` protects the same tuple at the
database boundary. A conflict returns HTTP 409. The losing request leaves no
booking header or partial details. Independent slots can both succeed.

Booking amounts use decimal arithmetic. The booking stores the quoted court
fee and any applied discount. Payment initiation takes the final amount from
the booking on the server.

## Booking and payment transitions

| Start | Event | Result |
| --- | --- | --- |
| No booking | Valid customer chooses available slots | Booking `PENDING`. The persisted details hold the slots. |
| Booking `PENDING` | Owner initiates VNPay checkout | A payment attempt is created or an eligible `PENDING` attempt is reused |
| Booking and attempt `PENDING` | A valid successful IPN settles the active attempt | Booking `PAID` and payment `SUCCESS` commit together |
| Payment `PENDING` | VNPay sends a verified terminal failure | Payment becomes `FAILED`. Slot release follows the booking's expiration rules. |
| Booking `PENDING` | A deadline or checkout release takes effect | Booking `EXPIRED` and deletion of slot details commit together |
| Booking `PENDING` with attempt in flight | Signed success arrives after the hold deadline, within the grace period | The expiry job still holds the slots and the receipt can settle |
| Booking `EXPIRED` or beyond the grace period | A verified successful receipt arrives too late to settle | Record it for reconciliation. An expired booking stays expired and released details stay absent. |
| Payment `SUCCESS` | The same confirmed receipt is delivered again | Acknowledge the prior confirmation and preserve the stored payment and booking |

The default in-flight grace period is five minutes after the booking deadline
when a `PENDING` attempt exists. Callback and expiration lock the same
booking and recheck eligibility after taking the lock. Settlement validates
signature, attempt reference and expected amount, and the partial unique
index on gateway transaction ID prevents two payments from claiming one
transaction. The browser return endpoint displays a result. The IPN path
records settlement.

The tests use PostgreSQL and signed gateway fixtures. A refund workflow and
provider-side sandbox execution have separate verification requirements.

## Test evidence

| Rule | Existing suite |
| --- | --- |
| One winner for the same slot, multi-court rollback and ordered locks | [BookingConcurrencyPostgresTest](../backend/src/test/java/com/bcm/service/BookingConcurrencyPostgresTest.java) |
| Duplicate callback, gateway transaction conflicts and expiration races | [PaymentCallbackConcurrencyPostgresTest](../backend/src/test/java/com/bcm/service/PaymentCallbackConcurrencyPostgresTest.java) |
| Grace period and late receipt reconciliation | [PaymentCallbackPostgresTest](../backend/src/test/java/com/bcm/service/PaymentCallbackPostgresTest.java) |
| Booking reads, writes and payment initiation respect ownership | [Access matrix](access-matrix.md) |
