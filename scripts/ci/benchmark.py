"""Run the fixed benchmark against a randomly named, disposable Compose project."""
import base64
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import hmac
import itertools
import json
import os
from pathlib import Path
import platform
import re
import secrets
import subprocess
from tempfile import TemporaryDirectory
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import uuid


ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / "backend/target"
K6 = "grafana/k6:2.4.0"
VIETNAM = timezone(timedelta(hours=7))
TMN = "CPBENCH1"
REPORT = "/analytics/revenue-breakdown?period=YEAR&detail=true"


def require(value, message):
    if not value:
        raise RuntimeError(message)


def main():
    os.chdir(ROOT)
    TARGET.mkdir(exist_ok=True)
    project = "courtpilot-bench-" + secrets.token_hex(5)
    signing_key = secrets.token_hex(32)
    env = {key: value for key, value in os.environ.items() if not key.startswith("BOOKING_")}
    env.update(DB_PASSWORD=secrets.token_hex(32), JWT_SECRET=base64.b64encode(secrets.token_bytes(48)).decode(),
               BOOKING_VNPAY_TMN_CODE=TMN, BOOKING_VNPAY_HASH_SECRET=signing_key,
               BOOKING_VNPAY_RETURN_URL="http://localhost:8080/api/payments/vnpay/return")
    rows = []
    with TemporaryDirectory(prefix=project) as temp:
        folder = Path(temp)
        override = folder / "compose.yml"
        override.write_text("""services:
  postgres:
    ports: !override []
  backend:
    ports: !override ["127.0.0.1::8080"]
    environment:
      BOOKING_AUTO_CHECKOUT_ENABLED: "false"
      BOOKING_EXPIRATION_ENABLED: "false"
  vnpay-ingress:
    ports: !override ["127.0.0.1::80"]
""", encoding="utf-8")
        compose = ["docker", "compose", "-p", project, "-f", "docker-compose.yml",
                   "-f", "docker/vnpay-sandbox.compose.yml", "-f", str(override),
                   "--env-file", ".env.example"]

        def run(*args, capture=False):
            return subprocess.check_output(compose + list(args), env=env, text=True).strip() if capture else (
                subprocess.run(compose + list(args), env=env, check=True)
            )

        def sql(query):
            return run("exec", "-T", "postgres", "psql", "-XAtq", "-v", "ON_ERROR_STOP=1",
                       "-U", "bcm_admin", "-d", "badminton_court_db", "-c", query, capture=True)

        def api(path, body=None, token=None, status=200):
            headers = {"Content-Type": "application/json", "X-Request-ID": "ignored-client-id"}
            if token:
                headers["Authorization"] = "Bearer " + token
            request = Request(f"http://{address}/api{path}",
                              data=json.dumps(body).encode() if body is not None else None, headers=headers)
            try:
                with urlopen(request, timeout=12) as response:
                    require(response.status == status, f"Unexpected status for {path}")
                    require(uuid.UUID(response.headers["X-Request-ID"]).version == 4, "Missing server request ID")
                    payload = json.load(response)
                    require(payload["success"], f"Request failed: {path}")
                    return payload["data"]
            except HTTPError as error:
                raise RuntimeError(f"{path.split('?')[0]} returned HTTP {error.code}") from None

        def workload(name, clients, requests, *, kind, expected, token=None, trial):
            (folder / "fixture.json").write_text(json.dumps(dict(
                clients=clients, requests=requests, token=token, kind=kind,
            )), encoding="utf-8")
            process = subprocess.run([
                "docker", "run", "--rm", "--network", project + "_default",
                "--mount", f"type=bind,src={Path(__file__).with_name('benchmark.js').resolve()},dst=/run.js,readonly",
                "--mount", f"type=bind,src={folder / 'fixture.json'},dst=/fixture.json,readonly",
                K6, "run", "--quiet", "/run.js",
            ], text=True, stdout=subprocess.PIPE)
            measured = json.loads(process.stdout.splitlines()[-1])
            measured.update(workload=name, trial=trial, clients=clients, requests=len(requests))
            print(json.dumps(measured), flush=True)
            rows.append(measured)
            require(process.returncode == 0 and measured["unexpected"] == 0 and
                    tuple(measured[key] for key in ("accepted", "conflicts", "replayed")) == expected,
                    f"{name}: wrong outcome distribution")

        def readiness():
            return run("exec", "-T", "backend", "bash", "-ec", """exec 3<>/dev/tcp/127.0.0.1/9090
printf 'GET /actuator/health/readiness HTTP/1.0\r\n\r\n' >&3
read -r protocol status reason <&3
echo "$status"
""", capture=True)

        try:
            run("up", "-d", "--build", "--wait", "--wait-timeout", "120", "postgres", "backend", "vnpay-ingress")
            address = run("port", "backend", "8080", capture=True)
            require(address.startswith("127.0.0.1:"), "Benchmark API must use a loopback host port")
            require(api("/health")["status"] == "UP" and readiness() == "200", "Initial readiness failed")
            try:
                urlopen(f"http://{address}/api/actuator/prometheus", timeout=5).close()
                raise RuntimeError("Prometheus is visible on the application port")
            except HTTPError as error:
                require(error.code in (401, 403, 404), "Unexpected public metric endpoint status")
            ingress = run("port", "vnpay-ingress", "80", capture=True)
            require(ingress.startswith("127.0.0.1:"), "Sandbox ingress binds beyond loopback")
            with urlopen("http://" + ingress + "/api/payments/vnpay/ipn", timeout=5) as response:
                require(json.load(response).get("RspCode") == "97", "Unsigned callback must be rejected")
            for route, method, status in (
                ("/api/payments/vnpay/return", "GET", 400),
                ("/api/payments/vnpay/ipn", "POST", 405),
                ("/api/health", "GET", 404),
                ("/actuator/prometheus", "GET", 404),
            ):
                try:
                    urlopen(Request("http://" + ingress + route, method=method), timeout=5).close()
                    raise RuntimeError(f"Unexpected success at sandbox ingress: {route}")
                except HTTPError as error:
                    require(error.code == status, f"Unexpected sandbox ingress status for {route}")
            run("stop", "postgres")
            require(api("/health")["status"] == "UP" and readiness() == "503", "DB failure probe mismatch")
            run("up", "-d", "--wait", "postgres")
            for _ in range(25):
                if readiness() == "200":
                    break
                time.sleep(1)
            else:
                raise RuntimeError("Readiness did not recover")

            def login(email):
                return api("/auth/login", {"email": email, "password": "Demo@123"})["accessToken"]

            customer_token = login("customer1@bcm.test")
            admin_token = login("admin@bcm.test")
            customer = sql("SELECT c.id FROM customers c JOIN users u ON c.user_id=u.id WHERE u.email='customer1@bcm.test'")
            courts = sql("""SELECT c.id FROM courts c JOIN branches b ON b.id=c.branch_id
                WHERE b.active AND c.deleted_at IS NULL AND c.status='AVAILABLE' AND c.base_price>0
                AND c.branch_id=(SELECT branch_id FROM courts WHERE deleted_at IS NULL AND status='AVAILABLE'
                    AND base_price>0 AND branch_id IN (SELECT id FROM branches WHERE active)
                    GROUP BY branch_id HAVING count(*)>=2 ORDER BY count(*) DESC,branch_id LIMIT 1)
                ORDER BY court_code""").splitlines()
            slots = sql("SELECT id FROM time_slots WHERE deleted_at IS NULL ORDER BY start_time").splitlines()
            require(len(courts) >= 2 and len(slots) >= 1, "Missing branch or slot fixtures")
            start = datetime.now(VIETNAM).date()
            independent_days = (100 + len(courts) * len(slots) - 1) // (len(courts) * len(slots))

            def detail(court, slot, day):
                return dict(courtId=court, timeSlotId=slot, bookingDate=str(day))

            def booking(*details):
                return dict(customerId=customer, details=details)

            def post(path, body):
                return dict(method="POST", path=path, body=body, expected=201)

            def get(path):
                return dict(method="GET", path=path, expected=200)

            def booking_rows():
                return tuple(map(int, sql(f"""SELECT (SELECT count(*) FROM bookings WHERE customer_id='{customer}') ||
                    '|' || count(*) FROM booking_details d JOIN bookings b ON b.id=d.booking_id
                    WHERE b.customer_id='{customer}'""").split("|")))

            api("/public/courts")
            api("/bookings", booking(detail(courts[0], slots[0], start + timedelta(days=4))), customer_token, 201)
            for trial in range(1, 4):
                date = start + timedelta(days=7 + (trial - 1) * (independent_days + 3))
                single = detail(courts[0], slots[0], date)
                app_rows = booking_rows()
                calls = 20 if trial == 1 else 50
                workload("same_slot", calls, [post("/bookings", booking(single))] * calls,
                         kind="booking", expected=(1, calls - 1, 0), token=customer_token, trial=trial)
                require(booking_rows() == (app_rows[0] + 1, app_rows[1] + 1), "Same-slot header/detail mismatch")

                targets = itertools.product((date + timedelta(days=n) for n in range(1, independent_days + 1)),
                                            courts, slots)
                requests = [post("/bookings", booking(detail(court, slot, day)))
                            for day, court, slot in itertools.islice(targets, 100)]
                app_rows = booking_rows()
                workload("independent_slots", (1, 10, 25)[trial - 1], requests,
                         kind="booking", expected=(100, 0, 0), token=customer_token, trial=trial)
                require(booking_rows() == (app_rows[0] + 100, app_rows[1] + 100), "Independent slot mismatch")

                day = date + timedelta(days=independent_days + 1)
                pair = [detail(court, slots[0], day) for court in courts[:2]]
                calls = (10, 25, 50)[trial - 1]
                app_rows = booking_rows()
                workload("reversed_courts", calls, [post("/bookings", booking(*(pair if i % 2 else pair[::-1])))
                         for i in range(calls)], kind="booking", expected=(1, calls - 1, 0),
                         token=customer_token, trial=trial)
                require(booking_rows() == (app_rows[0] + 1, app_rows[1] + 2), "Partial multi-court reservation")

                day += timedelta(days=1)
                booked = api("/bookings", booking(detail(courts[0], slots[0], day)), customer_token, 201)
                booked_id = uuid.UUID(booked["bookingId"])
                payment = api(f"/bookings/{booked_id}/payments", {"paymentMethod": "VNPAY"}, customer_token, 201)
                query = urlencode(sorted(dict(
                    vnp_TmnCode=TMN, vnp_TxnRef=payment["paymentAttemptId"].replace("-", ""),
                    vnp_Amount=int(Decimal(str(payment["amount"])) * 100), vnp_TransactionNo=trial + 10000,
                    vnp_BankCode="NCB", vnp_OrderInfo="Synthetic benchmark",
                    vnp_PayDate=datetime.now(VIETNAM).strftime("%Y%m%d%H%M%S"),
                    vnp_ResponseCode="00", vnp_TransactionStatus="00",
                ).items()))
                signature = hmac.new(signing_key.encode(), query.encode(), hashlib.sha512).hexdigest()
                calls = (10, 50, 100)[trial - 1]
                workload("ipn_replay", calls, [get(f"/payments/vnpay/ipn?{query}&vnp_SecureHash={signature}")] * calls,
                         kind="ipn", expected=(1, 0, calls - 1), trial=trial)
                require(sql(f"""SELECT b.status || '|' || count(p.id) || '|' ||
                    (sum(p.amount)=b.final_amount)::text FROM bookings b
                    JOIN payment_transactions p ON p.booking_id=b.id AND p.status='SUCCESS'
                    WHERE b.id='{booked_id}' GROUP BY b.id""") == "PAID|1|true", "IPN settlement mismatch")

                product = uuid.uuid4()
                sql(f"""INSERT INTO products(id,category_id,name,type,unit,price,stock_quantity)
                     SELECT '{product}',category_id,'Synthetic stock {trial}','GOODS','chai',10000,1
                     FROM products WHERE type='GOODS' AND category_id IS NOT NULL LIMIT 1""")
                payloads = [dict(customerPhone=f"0794700{trial:02d}{buyer}", paymentMethod="CASH", paymentConfirmed=True,
                                 idempotencyKey=str(uuid.uuid4()), expectedTotal=10000,
                                 items=[dict(productId=str(product), quantity=1)]) for buyer in (1, 2)]
                workload("last_stock", 2, [post("/pos/sales", payload) for payload in payloads], kind="stock",
                         expected=(1, 1, 0), token=admin_token, trial=trial)
                key1, key2 = (payload["idempotencyKey"] for payload in payloads)
                require(sql(f"""SELECT stock_quantity || '|' || (SELECT count(*) FROM invoices
                    WHERE pos_request_key IN ('{key1}','{key2}')) || '|' ||
                    (SELECT count(*) FROM invoice_details d JOIN payment_transactions p ON p.invoice_id=d.invoice_id
                     WHERE d.product_id='{product}' AND p.status='SUCCESS')
                    FROM products WHERE id='{product}'""") == "0|1|1", "POS stock, invoice or receipt mismatch")

            reports_before = int(sql("SELECT count(*) FROM invoices WHERE status='PAID' AND booking_id IS NULL"))
            for size in (1, 10):
                if size == 10:
                    sql((ROOT / "scripts/ci/benchmark-revenue.sql").read_text(encoding="utf-8"))
                require(int(sql("SELECT count(*) FROM invoices WHERE status='PAID' AND booking_id IS NULL"))
                        == reports_before * size, "Unexpected reporting fixture size")
                api(REPORT, token=admin_token)
                for trial in range(1, 4):
                    workload(f"revenue_{size}x", 5, [get(REPORT)] * 30, kind="read",
                             expected=(30, 0, 0), token=admin_token, trial=trial)

            metrics = run("exec", "-T", "backend", "bash", "-ec", """exec 3<>/dev/tcp/127.0.0.1/9090
printf 'GET /actuator/prometheus HTTP/1.0\r\n\r\n' >&3
cat <&3
""", capture=True)
            for metric in ("http_server_requests_seconds_bucket", "hikaricp_connections_active",
                           "courtpilot_booking_conflicts_total", "courtpilot_payment_ipn_total",
                           "courtpilot_pos_stock_conflicts_total"):
                require(metric in metrics, f"Missing observed metric {metric}")
            log = run("logs", "--no-color", "--no-log-prefix", "backend", capture=True)
            require(all(item in log for item in ("requestId", "booking.conflict", "payment.ipn", "pos.stock_conflict"))
                    and all(value not in log for value in (signing_key, customer_token, admin_token)),
                    "Structured event or log redaction check failed")
            sql((ROOT / "db/checks/verify-portfolio-constraints.sql").read_text(encoding="utf-8"))
            require(sql("SELECT deadlocks FROM pg_stat_database WHERE datname=current_database()") == "0",
                    "PostgreSQL detected a deadlock")
            host = subprocess.check_output(["docker", "info", "--format", "{{.NCPU}}|{{.MemTotal}}"], text=True).strip()
            plans = sql("""EXPLAIN (ANALYZE, BUFFERS) SELECT id,total_amount FROM invoices
                          WHERE status='PAID' AND deleted_at IS NULL AND created_at>=date_trunc('year',now())""")
            summary = dict(
                sha=subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
                postgresql=sql("SHOW server_version"),
                jvm=run("exec", "-T", "backend", "sh", "-c", "java -version 2>&1", capture=True).splitlines()[0],
                platform=platform.platform(), engine_cpu_memory=host, k6=K6, reporting_rows_1x=reports_before,
                reporting_rows_10x=reports_before * 10, readiness="200 -> 503 -> 200", deadlocks=0,
                sandbox_ingress="IPN signature, return, method and route checks passed with synthetic settings",
                sql_plan=plans, results=rows,
            )
            (TARGET / "benchmark-summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
        except Exception:
            log = run("logs", "--no-color", "--no-log-prefix", "--tail", "20", "backend", capture=True)
            for value in (env["DB_PASSWORD"], env["JWT_SECRET"], signing_key):
                log = log.replace(value, "[redacted]")
            print(re.sub(r"eyJ[A-Za-z0-9_.-]+", "[redacted]", log), flush=True)
            raise
        finally:
            subprocess.run(compose + ["down", "--volumes", "--remove-orphans"], env=env, check=True)


if __name__ == "__main__":
    main()
