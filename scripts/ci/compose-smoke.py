"""Exercise the three Compose images and settlement against a new demo volume."""
import base64
import json
import os
from pathlib import Path
import secrets
import subprocess
from tempfile import TemporaryDirectory
import time
from urllib.error import URLError
from urllib.request import Request, urlopen


def call_api(port, path, body=None):
    origin = f"http://127.0.0.1:{port}"
    request = Request(f"{origin}/api/{path}", data=body,
                      headers={"Content-Type": "application/json", "Origin": origin})
    with urlopen(request, timeout=3) as response:
        payload = json.load(response)
        if not payload.get("success"):
            raise RuntimeError(f"Demo API failed: {path}")
        return payload["data"]


def wait_for_proxy(port):
    for _ in range(45):
        try:
            call_api(port, "health")
            return
        except (URLError, ConnectionError, TimeoutError):
            time.sleep(1)
    raise RuntimeError(f"Proxy on port {port} never reached the API")


def main():
    root = Path(__file__).resolve().parents[2]
    os.chdir(root)
    env = {key: value for key, value in os.environ.items() if not key.startswith("BOOKING_VNPAY_")}
    env.update(
        DB_PASSWORD=secrets.token_hex(24),
        JWT_SECRET=base64.b64encode(secrets.token_bytes(48)).decode(),
        BCM_CHECKOUT_TEST_API="http://127.0.0.1:58098/api",
        COMPOSE_PARALLEL_LIMIT="1",
    )
    project = "courtpilot-smoke-" + secrets.token_hex(5)
    with TemporaryDirectory(prefix=project) as temp:
        override = Path(temp, "smoke.yml")
        override.write_text("""services:
  postgres:
    ports: !override []
  backend:
    ports: !override []
    environment:
      BOOKING_AUTO_CHECKOUT_ENABLED: "false"
      BOOKING_EXPIRATION_ENABLED: "false"
  web-admin:
    ports: !override ["127.0.0.1:58098:80"]
  web-user:
    ports: !override ["127.0.0.1:58097:80"]
  prometheus:
    ports: !override ["127.0.0.1:58096:9090"]
""", encoding="utf-8")
        compose = [
            "docker", "compose", "--project-name", project, "--file", "docker-compose.yml",
            "--file", str(override), "--env-file", ".env.example",
        ]

        def run(args, **kwargs):
            return subprocess.run(compose + args, env=env, check=True, **kwargs)

        def psql(*args, **kwargs):
            return run([
                "exec", "-T", "postgres", "psql", "-X", "-U", "bcm_admin",
                "-d", "badminton_court_db", "-v", "ON_ERROR_STOP=1", *args,
            ], **kwargs)

        def scalar(sql):
            return psql("-Atc", sql, text=True, stdout=subprocess.PIPE).stdout.strip()

        try:
            run(["config", "--quiet"])
            run(["up", "-d", "--build", "--wait", "--wait-timeout", "90"])
            for port, account, role in [
                (58098, "admin@bcm.test", "ADMIN"), (58097, "customer1@bcm.test", "CUSTOMER"),
            ]:
                wait_for_proxy(port)
                credentials = json.dumps({"email": account, "password": "Demo@123"}).encode()
                login = call_api(port, "auth/login", credentials)
                if not login["accessToken"] or role not in login["user"]["roles"]:
                    raise RuntimeError(f"Wrong identity through {role} proxy")
            psql(input=Path("db/checks/verify-demo-seed.sql").read_bytes())
            env["BCM_CHECKOUT_BOOKING_IDS"] = scalar("""
              SELECT json_agg(b.id ORDER BY b.id)
              FROM bookings b
              WHERE b.id IN (
                SELECT uuid_generate_v5('bcd00000-0000-4000-8000-000000000001',
                       'live-checkout-' || dates.day || '-' || n)
                FROM (SELECT DISTINCT created_at::date AS day FROM bookings) dates
                CROSS JOIN generate_series(1,3) n
              )
            """)
            if len(json.loads(env["BCM_CHECKOUT_BOOKING_IDS"]) or []) != 3:
                raise RuntimeError("Expected three seeded checkout bookings")
            if env.get("BCM_CAPTURE_PORTFOLIO") == "1":
                env["BCM_PORTFOLIO_FIXTURE"] = scalar("""
                  SELECT json_build_object('checkoutBookingId',
                    (SELECT booking_id FROM invoices WHERE id=uuid_generate_v5(
                       'bcd00000-0000-4000-8000-000000000001', 'live-pos-' ||
                       (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)),
                    'booking',json_build_object('customerId',c.id,'details',json_build_array(json_build_object(
                       'courtId',(SELECT id FROM courts WHERE status='AVAILABLE' AND deleted_at IS NULL
                         AND base_price>0 ORDER BY court_code LIMIT 1),
                       'timeSlotId',(SELECT id FROM time_slots WHERE deleted_at IS NULL ORDER BY start_time LIMIT 1),
                       'bookingDate',current_date + 7))))
                  FROM customers c JOIN users u ON u.id=c.user_id WHERE u.email='customer1@bcm.test'
                """)
                run(["up", "-d", "--wait", "prometheus"])
                subprocess.run(["node", "scripts/ci/capture-portfolio.cjs"], env=env, check=True)
            receipts = "SELECT count(*) FROM payment_transactions WHERE status='SUCCESS'"
            stock = "SELECT md5(string_agg(id::text || ':' || stock_quantity::text, ',' ORDER BY id)) FROM products"
            before = int(scalar(receipts))
            inventory = scalar(stock)
            smoke = subprocess.run(["node", "scripts/verify-checkout-demo.mjs"], env=env,
                                   check=True, text=True, stdout=subprocess.PIPE)
            summary = json.loads(smoke.stdout.splitlines()[-1])
            if int(scalar(receipts)) - before != summary["addedReceipts"] or scalar(stock) != inventory:
                raise RuntimeError("Unexpected duplicate receipts or stock changes after checkout")
            psql(input=Path("db/checks/verify-runtime.sql").read_bytes())
            print(smoke.stdout, end="")
            print("Verified both proxies, demo schema, receipt count and whole inventory fingerprint")
        finally:
            subprocess.run(compose + ["--profile", "monitoring", "down", "--volumes", "--remove-orphans"],
                           env=env, check=True)


if __name__ == "__main__":
    main()
