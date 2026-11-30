"""Verify fresh SQL, a populated forward upgrade, rejection and backup recovery."""
import base64
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
from urllib.error import URLError
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parents[2]
IDENTITY = "upgrades/email-identity-upgrade.sql"
TABLES = ("bookings", "booking_details", "payment_transactions", "invoices", "invoice_details",
          "products", "import_orders", "import_order_details", "user_roles")


def main():
    os.chdir(ROOT)
    manifest = json.loads(Path("db/migration-manifest.json").read_text(encoding="utf-8"))
    env = dict(os.environ, DB_PASSWORD=secrets.token_hex(24),
               JWT_SECRET=base64.b64encode(secrets.token_bytes(48)).decode())
    resource = "courtpilot-drill-" + secrets.token_hex(5)
    database = resource + "-pg"
    image = resource + ":backend"
    api = resource + "-api"

    def docker(*args, capture=False, check=True, data=None):
        return subprocess.run(["docker", *args], check=check, input=data,
                              stdout=subprocess.PIPE if capture else None)

    compose = subprocess.check_output(
        ["docker", "compose", "--env-file", ".env.example", "config", "--format", "json"], env=env)
    mounts = json.loads(compose)["services"]["postgres"]["volumes"]
    actual = {Path(m["target"]).name: Path(m["source"]).resolve().relative_to(ROOT / "db").as_posix()
              for m in mounts if m["target"].startswith("/docker-entrypoint-initdb.d/")}
    if actual != {step["init"]: step["file"] for step in manifest}:
        raise RuntimeError("Compose initialization differs from the migration manifest")

    def psql(db, *args, **kwargs):
        return docker("exec", "-i", database, "psql", "-X", "-q", "-U", "postgres",
                      "-d", db, "-v", "ON_ERROR_STOP=1", *args, **kwargs)

    def sql(db, query):
        return psql(db, "-Atc", query, capture=True).stdout.decode().strip()

    def apply(db, file, **kwargs):
        return psql(db, data=Path("db", file).read_bytes(), **kwargs)

    def create(db):
        docker("exec", database, "createdb", "-U", "postgres", db)

    def dump(db, filename):
        docker("exec", database, "pg_dump", "-U", "postgres", "-Fc", "-f", filename, db)
        listing = docker("exec", database, "pg_restore", "--list", filename, capture=True)
        if not listing.stdout:
            raise RuntimeError("Empty backup archive")

    def restore(db, filename):
        create(db)
        docker("exec", database, "pg_restore", "-U", "postgres", "--single-transaction",
               "--exit-on-error", "-d", db, filename)

    def fingerprint(db):
        values = {table: sql(db, f"SELECT count(*) || ':' || md5(coalesce(string_agg("
                                   f"row_to_json(t)::text, ',' ORDER BY t.id), '')) FROM {table} t")
                  for table in TABLES if table != "user_roles"}
        values["user_roles"] = sql(db, "SELECT count(*) || ':' || md5(coalesce(string_agg("
                                       "user_id::text || ':' || role_id::text, ',' ORDER BY user_id, role_id), ''))"
                                       " FROM user_roles")
        values["users"] = sql(db, "SELECT count(*) || ':' || md5(coalesce(string_agg("
                                  "id::text || ':' || lower(btrim(email)) || ':' || token_version::text, ',' ORDER BY id), ''))"
                                  " FROM users")
        return values

    def check_db(db):
        apply(db, "checks/verify-runtime.sql")
        if sql(db, "SELECT to_regclass('public.uq_users_email_lower') IS NOT NULL") != "t":
            raise RuntimeError("Normalized email constraint is missing")

    def verify_api(db):
        docker("run", "-d", "--name", api, "--network", resource, "-p", "127.0.0.1::8080",
               "-e", f"DB_URL=jdbc:postgresql://{database}:5432/{db}",
               "-e", "DB_USER=postgres", "-e", f"DB_PASSWORD={env['DB_PASSWORD']}",
               "-e", f"JWT_SECRET={env['JWT_SECRET']}", "-e", "BCM_SEED_ENABLED=false",
               "-e", "BOOKING_AUTO_CHECKOUT_ENABLED=false", "-e", "BOOKING_EXPIRATION_ENABLED=false", image)
        try:
            address = docker("port", api, "8080/tcp", capture=True).stdout.decode().strip()
            for _ in range(45):
                try:
                    with urlopen("http://" + address + "/api/public/courts", timeout=3) as response:
                        if json.load(response).get("data"):
                            print(f"API reads a populated court catalog on {db}")
                            return
                except (URLError, TimeoutError, ConnectionError):
                    pass
                time.sleep(1)
            docker("logs", "--tail", "35", api)
            raise RuntimeError(f"API startup or catalog smoke failed on {db}")
        finally:
            docker("rm", "-f", api)

    docker("network", "create", resource, capture=True)
    try:
        docker("run", "-d", "--name", database, "--network", resource,
               "-e", f"POSTGRES_PASSWORD={env['DB_PASSWORD']}", "postgres:15-alpine", capture=True)
        for _ in range(35):
            if docker("exec", database, "pg_isready", "-h", "127.0.0.1", "-U", "postgres",
                      capture=True, check=False).returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("Disposable PostgreSQL did not become ready")

        create("fresh")
        create("legacy")
        for step in manifest:
            apply("fresh", step["file"])
            if step["file"] != IDENTITY:
                apply("legacy", step["file"])
        check_db("fresh")
        sql("legacy", "UPDATE users SET email=upper(email) WHERE email='admin@bcm.test'")
        legacy = fingerprint("legacy")
        dump("legacy", "/tmp/before.dump")

        restore("upgraded", "/tmp/before.dump")
        apply("upgraded", IDENTITY)
        check_db("upgraded")
        if fingerprint("upgraded") != legacy or sql("upgraded", "SELECT count(*) FROM users WHERE email='admin@bcm.test'") != "1":
            raise RuntimeError("Forward upgrade changed financial data or failed to normalize identity")
        apply("upgraded", IDENTITY)
        if fingerprint("upgraded") != legacy:
            raise RuntimeError("Repeated identity upgrade changed business data")

        restore("rollback_copy", "/tmp/before.dump")
        if fingerprint("rollback_copy") != legacy or sql("rollback_copy", "SELECT count(*) FROM users WHERE email='ADMIN@BCM.TEST'") != "1":
            raise RuntimeError("Pre-upgrade restore changed data or schema state")
        sql("rollback_copy", "INSERT INTO users(email,password_hash,full_name,phone)"
                             " VALUES ('admin@bcm.test','!','Synthetic collision','0000000000')")
        rejected = fingerprint("rollback_copy")
        if apply("rollback_copy", IDENTITY, check=False).returncode == 0 or fingerprint("rollback_copy") != rejected:
            raise RuntimeError("Incompatible data was accepted or rewritten")

        dump("upgraded", "/tmp/after.dump")
        restore("restored", "/tmp/after.dump")
        check_db("restored")
        if fingerprint("restored") != legacy:
            raise RuntimeError("Restored database differs from the upgraded snapshot")
        apply("upgraded", "checks/verify-portfolio-constraints.sql")
        docker("build", "-t", image, "backend")
        for db in ("fresh", "upgraded", "restored"):
            verify_api(db)
        print("Fresh, forward upgrade, repeat, rejection, rollback snapshot and post-upgrade restore passed")
    finally:
        docker("rm", "-fv", database, check=False)
        docker("network", "rm", resource, check=False)


if __name__ == "__main__":
    main()
