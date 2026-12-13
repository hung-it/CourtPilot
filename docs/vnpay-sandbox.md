# Verify a live VNPay sandbox payment

Register or sign into a test merchant and use a stable HTTPS hostname for
this drill. Configure the provider's server-to-server IPN as
`https://<sandbox-host>/api/payments/vnpay/ipn`. The browser return URL is
`https://<sandbox-host>/api/payments/vnpay/return`.
[VNPay integration guide](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)

Copy `.env.example` to the Git-ignored `.env.sandbox.local`. Generate separate
database and JWT values as described in the README. Set the test merchant
code, signing secret and HTTPS return URL in that file. Use only the issued
sandbox credentials and payment endpoint.

```powershell
$sandbox = @('-p','courtpilot-vnpay-qa','-f','docker-compose.yml',
             '-f','docker/vnpay-sandbox.compose.yml','--env-file','.env.sandbox.local')
docker compose @sandbox up -d --build --wait
```

Point the HTTPS tunnel at `http://127.0.0.1:58175`. Before registering IPN,
verify that `GET /api/health` gets 404 over the tunnel and that a GET to the
IPN path without provider fields receives the normal rejection acknowledgment.
The Admin and Customer demo remain on localhost ports 58173 and 58174.
Turn off request capture in the tunnel console where applicable. Query strings
contain signed provider parameters and must stay out of shared evidence.

1. Sign into the Customer demo. Create a new future booking and initiate
   VNPay. Complete a sandbox payment with a provider test method before expiry.
2. Match the booking and attempt privately using identifiers from the local
   application. Require a provider IPN acknowledgment `00`, then verify
   `PAID`, exactly one `SUCCESS` gateway receipt, and equal booking and receipt
   amounts in PostgreSQL. A browser result page alone cannot demonstrate settlement.
3. Save the tested SHA, timestamp, HTTP and provider outcomes, and row counts
   in the progress log. Exclude credentials, tokens, signatures, provider
   payloads and customer details. Stop the tunnel when the drill ends.

The repeat-delivery test uses the signed local fixture in CI. A registered
merchant and reachable IPN are still required for the release check.
