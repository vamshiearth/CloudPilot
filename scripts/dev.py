#!/usr/bin/env python3
"""Run and test CloudPilot on your own computer.

  python scripts/dev.py setup         once: secrets, packages, the whole system, demo accounts
  python scripts/dev.py start         the whole system in Docker, on http://localhost:3000
  python scripts/dev.py infra         only PostgreSQL, Redis and Kafka, to run the rest from VS Code
  python scripts/dev.py stop          stop it and keep the data
  python scripts/dev.py check         the tests CI runs, before you push
  python scripts/dev.py check core    only one part: core, audit or web

Needs Docker and Node.js. The checks use databases of their own."""
import argparse
import base64
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = ROOT / ".env"
APPS = ("core-backend", "audit-service", "frontend")
TEST_DB, TEST_REDIS = "cloudpilot-local-test-db", "cloudpilot-local-test-redis"


def run(*command, cwd=ROOT) -> None:
    print("\n>", *command, flush=True)
    subprocess.run([str(c) for c in command], cwd=cwd, check=True)


def quietly(*command) -> bool:
    return subprocess.run(command, cwd=ROOT, capture_output=True).returncode == 0


def need_docker() -> None:
    if not shutil.which("docker") or not quietly("docker", "info"):
        raise SystemExit("Docker is not running. Open Docker Desktop, wait until it says "
                         "'Engine running', then try again.")


def npm(*arguments) -> None:
    program = shutil.which("npm")
    if not program:
        raise SystemExit("Node.js was not found. Install it from https://nodejs.org and try again.")
    version = subprocess.run(["node", "--version"], capture_output=True, text=True).stdout.strip()
    if tuple(int(n) for n in re.findall(r"\d+", version)[:2]) < (20, 19):
        raise SystemExit(f"Node.js {version} is too old for this project. Install version 22 or newer.")
    run(program, *arguments, cwd=ROOT / "frontend")


def write_env() -> None:
    if ENV_FILE.exists():
        return
    password = secrets.token_hex(16)
    ENV_FILE.write_text(f"""# Written by scripts/dev.py. Git ignores this file.
COMPOSE_PROJECT_NAME=cloudpilot-local
POSTGRES_PORT=5437
REDIS_PORT=6380
KAFKA_PORT=9094
POSTGRES_PASSWORD={password}
JWT_SECRET={base64.b64encode(secrets.token_bytes(48)).decode()}

# The same settings for running Core and the Audit Service from VS Code
SPRING_DATASOURCE_PASSWORD={password}
AUDIT_DB_PASSWORD={password}
SPRING_DATA_REDIS_PORT=6380
SPRING_KAFKA_BOOTSTRAP_SERVERS=localhost:9094
""", encoding="utf-8")


def need_setup() -> None:
    if not ENV_FILE.exists():
        raise SystemExit("Run `python scripts/dev.py setup` first.")


def start(_=None) -> int:
    need_docker()
    need_setup()
    run("docker", "compose", "up", "-d", "--build", "--wait", "--wait-timeout", "300")
    print("\nCloudPilot is running on http://localhost:3000")
    return 0


def add_demo_accounts() -> None:
    print("\n> adding demo accounts from backend/dev-seed.sql", flush=True)
    with open(ROOT / "backend/dev-seed.sql", "rb") as seed:
        subprocess.run(["docker", "compose", "exec", "-T", "postgres", "psql", "-q", "-U", "postgres",
                        "-d", "cloudpilot_db", "-v", "ON_ERROR_STOP=1"],
                       cwd=ROOT, stdin=seed, stdout=subprocess.DEVNULL, check=True)


def sign_in() -> None:
    """Through the website's address, so this covers the website, Core and the database."""
    sql = (ROOT / "backend/dev-seed.sql").read_text(encoding="utf-8")
    email, password = re.search(r"\('(john@[^']+)', crypt\('([^']+)'", sql).groups()
    request = urllib.request.Request(
        "http://127.0.0.1:3000/api/auth/login", method="POST",
        data=json.dumps({"email": email, "password": password}).encode(),
        headers={"Content-Type": "application/json"})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=30) as response:
        assert json.load(response)["token"]
    print(f"Signed in as {email}. The password is in backend/dev-seed.sql.")


def setup(_) -> int:
    need_docker()
    write_env()
    npm("ci", "--no-audit", "--no-fund")
    start()
    add_demo_accounts()
    sign_in()
    return 0


def infra(_) -> int:
    """The apps are stopped first: they use the same ports as the ones VS Code starts."""
    need_docker()
    need_setup()
    run("docker", "compose", "stop", *APPS)
    run("docker", "compose", "up", "-d", "--wait", "postgres", "redis", "kafka")
    return 0


def stop(_) -> int:
    run("docker", "compose", "stop")
    return 0


def start_test_databases() -> None:
    """The same as in CI. All test containers share one network, so localhost works between them."""
    need_docker()
    remove_test_databases()
    run("docker", "run", "-d", "--name", TEST_DB, "--tmpfs", "/var/lib/postgresql/data",
        "-e", "POSTGRES_PASSWORD=cloudpilot", "-e", "POSTGRES_DB=cloudpilot_db",
        "-v", f"{ROOT / 'docker/postgres/init.sql'}:/docker-entrypoint-initdb.d/01-init.sql:ro",
        "postgres:16-alpine")
    run("docker", "run", "-d", "--name", TEST_REDIS, "--network", f"container:{TEST_DB}", "redis:7-alpine")
    for _ in range(60):
        if quietly("docker", "exec", TEST_DB, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"):
            return
        time.sleep(1)
    raise SystemExit("The test database did not start.")


def remove_test_databases() -> None:
    quietly("docker", "rm", "-f", "-v", TEST_REDIS, TEST_DB)


def maven(folder: str, *arguments) -> None:
    """In a container with Java 21, on a copy of the code, as CI does."""
    start_test_databases()
    try:
        run("docker", "run", "--rm", "--network", f"container:{TEST_DB}",
            "-v", f"{ROOT / folder}:/source:ro", "-v", "cloudpilot-local-maven:/root/.m2",
            "-e", "AUDIT_DB_PASSWORD=cloudpilot", "maven:3.9-eclipse-temurin-21", "sh", "-c",
            " ".join(["cp -r /source /work && rm -rf /work/target && cd /work && mvn -B -ntp verify", *arguments]))
    finally:
        remove_test_databases()


def web() -> None:
    """The packages first: a pull can bring in new ones."""
    npm("install", "--no-audit", "--no-fund")
    npm("run", "build")


CHECKS = {
    "core": lambda: maven("backend", "-Dcloudpilot.redis.integration=true"),
    "audit": lambda: maven("audit-service"),
    "web": web,
}


def check(args) -> int:
    results = []
    for name in args.parts or CHECKS:
        started = time.time()
        try:
            CHECKS[name]()
            passed = True
        except subprocess.CalledProcessError as error:
            print(f"\n{name}: a command failed with exit code {error.returncode}")
            passed = False
        results.append((name, passed, time.time() - started))
    print("\n" + "-" * 32)
    for name, passed, seconds in results:
        print(f"{'PASSED' if passed else 'FAILED'}  {name:<8} {seconds:6.0f} s")
    return 0 if all(passed for _, passed, _ in results) else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(required=True, metavar="command")
    for name, action in (("setup", setup), ("start", start), ("infra", infra), ("stop", stop)):
        commands.add_parser(name).set_defaults(run=action)
    part = commands.add_parser("check")
    part.add_argument("parts", nargs="*", metavar="part", help="core, audit or web")
    part.set_defaults(run=check)
    args = parser.parse_args()
    unknown = set(getattr(args, "parts", [])) - set(CHECKS)
    if unknown:
        parser.error(f"unknown part: {', '.join(sorted(unknown))}. Choose from {', '.join(CHECKS)}.")
    try:
        return args.run(args)
    except subprocess.CalledProcessError as error:
        print(f"\nStopped: a command failed with exit code {error.returncode}.")
        return 1


if __name__ == "__main__":
    sys.exit(main())
