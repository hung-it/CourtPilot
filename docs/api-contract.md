# CourtPilot API contract

The generated OpenAPI document is at `/api/api-docs`. Endpoints below
are relative to its `/api` server. Protected routes accept the application's
JWT bearer token.

| Operation | Access | Outcome |
| --- | --- | --- |
| POST `/bookings` | CUSTOMER, own profile | 201 reserves slots, 409 reports conflicts |
| POST `/bookings/{bookingId}/payments` | CUSTOMER, own booking | 201 returns the attempt, 403 rejects another owner |
| GET `/payments/vnpay/ipn` | Signed provider request | HTTP 200 with native `RspCode` and `Message` |
| POST `/pos/sales` | STAFF or ADMIN | 201 creates or replays the sale for the same request key |
| GET or POST `/checkout/{bookingIdentifier}` | STAFF or ADMIN | 200 previews or settles the identified booking |
| POST `/import-orders/{id}/approve` | ADMIN | 200 receives the draft and updates inventory |
| GET `/analytics/invoices/{id}` | STAFF or ADMIN | 200 returns snapshots and receipts |
| GET `/analytics/revenue-breakdown` | ADMIN | 200 reports finalized revenue |

Application responses use `{success, message, data, timestamp}` and omit
`data` when there is no payload. Validation errors can include field messages
in `data`. Protected routes
return 401 for missing authentication and 403 for denied access. A missing
record uses 404. A conflicting reservation uses 409. Some invalid payment
and checkout states use 400.

Use the latest checkout preview's `amountDue` before confirming payment.
For example, `POST /checkout/{bookingIdentifier}` can send this body.

```json
{"paymentMethod":"CASH","paymentConfirmed":true,"expectedAmountDue":24000}
```

A competing reservation receives HTTP 409 with an error such as this.

```json
{"success":false,"message":"This time slot is already booked","timestamp":"2026-11-30T13:00:00"}
```

The IPN acknowledgment uses 00 for a handled notification, 01 for an unknown
reference, 02 for an acknowledged replay, 04 for amount mismatch, 97 for an
invalid signature and 99 for other rejected or conflicting results. The
browser return is a separate display path.

HTTP acceptance verifies generated operation statuses, the native IPN
schema and role authorization. The OpenAPI base URL is relative to the
current host so it works through either local proxy.
