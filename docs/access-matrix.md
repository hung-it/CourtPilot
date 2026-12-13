# Access matrix

The matrix covers the routes selected for the portfolio baseline. Paths
include the application's `/api` prefix.

| Operation | Anonymous | CUSTOMER | STAFF | ADMIN |
| --- | --- | --- | --- | --- |
| `GET /api/bookings`, `GET /api/bookings/{bookingId}` | 401 | Own bookings | 403 for STAFF-only | 403 for ADMIN-only |
| `POST /api/bookings`, booking detail/contact updates | 401 | Own account or booking | 403 for STAFF-only | 403 for ADMIN-only |
| `POST /api/bookings/{bookingId}/payments` | 401 | Own booking | 403 for STAFF-only | 403 for ADMIN-only |
| `GET /api/analytics/invoices`, `GET /api/analytics/invoices/{id}` | 401 | 403 | Allowed | Allowed |
| `GET /api/analytics/revenue`, `/revenue-breakdown`, `/revenue-dashboard` and statistics routes | 401 | 403 | 403 | Allowed |
| `/api/admin/accounts/**` | 401 | 403 | 403 | Allowed |
| `GET /api/payments/vnpay/ipn` and `GET /api/payments/vnpay/return` | Gateway signature checked | Same | Same | Same |

The booking routes require the CUSTOMER role and an active customer profile.
Ownership failure for another customer's known booking returns 403. The
administrative desk flows use separate endpoints.

The [HTTP acceptance suite](../backend/src/test/java/com/bcm/acceptance/AccountSecurityAcceptanceTest.java)
issues real application JWTs for invoice analytics and administrative routes.
[BookingHistoryPostgresTest](../backend/src/test/java/com/bcm/service/BookingHistoryPostgresTest.java)
and [BookingWriteAuthorizationPostgresTest](../backend/src/test/java/com/bcm/service/BookingWriteAuthorizationPostgresTest.java)
cover booking ownership and the absence of write side effects on denial.
