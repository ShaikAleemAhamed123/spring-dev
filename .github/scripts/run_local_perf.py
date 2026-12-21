#!/usr/bin/env python3
"""Starts local backend/UI targets, runs k6 suites, and builds the combined report."""
from __future__ import annotations

import atexit
import json
import os
import shutil
import signal
import subprocess
import sys
from pathlib import Path

PROCESSES: list[subprocess.Popen[bytes]] = []


def cleanup() -> None:
    for process in PROCESSES:
        if process.poll() is not None:
            continue
        process.terminate()
        try:
            process.wait(timeout=2)
        except subprocess.TimeoutExpired:
            process.kill()


atexit.register(cleanup)
for signum in (signal.SIGINT, signal.SIGTERM):
    signal.signal(signum, lambda _sig, _frame: (cleanup(), sys.exit(128 + _sig)))


def spawn(command: list[str], log_path: Path, cwd: str | None = None, env: dict[str, str] | None = None) -> None:
    with open(log_path, "w", encoding="utf-8") as log_handle:
        process = subprocess.Popen(command, cwd=cwd, env=env, stdout=log_handle, stderr=subprocess.STDOUT)
    PROCESSES.append(process)


services = json.loads(os.environ["SERVICES_JSON"])
profile = os.environ["PROFILE"]
base_url_override = os.environ.get("BASE_URL_OVERRIDE", "")

for service in services:
    service_path = Path(service)
    if (service_path / "pom.xml").exists():
        jars = [
            path
            for path in sorted((service_path / "target").glob("*.jar"))
            if not path.name.endswith(".original")
        ]
        if not jars:
            print(f"Error: no packaged JAR found for {service}", file=sys.stderr)
            raise SystemExit(1)
        env = dict(os.environ)
        env["SPRING_PROFILES_ACTIVE"] = "local,test-auth"
        spawn(["java", "-jar", str(jars[0])], Path(f"/tmp/{service}.log"), env=env)
    elif (service_path / "package.json").exists():
        ports = {"fintech-ui": 5173, "banking-ui": 5174, "portfolio-ui": 5175}
        port = ports.get(service)
        if port is None:
            print(f"Error: No local preview port configured for UI service {service}", file=sys.stderr)
            raise SystemExit(1)
        spawn(
            ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"],
            Path(f"/tmp/{service}.log"),
            cwd=service,
        )

overall_status = 0
failed_services: list[str] = []
for service in services:
    env = dict(os.environ)
    env["BASE_URL"] = base_url_override
    result = subprocess.run(["./perf-tests/run.sh", service, profile, "local"], env=env)
    if result.returncode != 0:
        overall_status = 1
        failed_services.append(service)
        log_path = Path(f"/tmp/{service}.log")
        if log_path.exists():
            reports_dir = Path("perf-tests/reports")
            reports_dir.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(log_path, reports_dir / f"{service}-{profile}-local.service.log")
            print(f"=== Tail of /tmp/{service}.log ===")
            lines = log_path.read_text(encoding="utf-8", errors="replace").splitlines()[-40:]
            if lines:
                print("\n".join(lines))

summary_args = [
    "python3",
    "perf-tests/common/perf_helper.py",
    "summarize",
    "--reports-dir",
    "perf-tests/reports",
    "--title",
    f"Perf Local ({profile})",
    "--html",
    "perf-tests/reports/index.html",
    "--markdown",
    os.environ.get("GITHUB_STEP_SUMMARY", ""),
    "--only",
    ",".join(services),
    "--gh-annotations",
]
subprocess.run(summary_args)

if overall_status != 0:
    print(f"Perf suite failed for: {' '.join(failed_services)}", file=sys.stderr)
raise SystemExit(overall_status)
