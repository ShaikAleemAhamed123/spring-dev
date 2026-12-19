#!/usr/bin/env python3
"""Runs k6 suites against resolved perf URLs and builds the combined report."""
from __future__ import annotations

import json
import os
import subprocess
import sys

services = json.loads(os.environ["SERVICES_JSON"])
urls = json.loads(os.environ["SERVICE_URLS_JSON"])
profile = os.environ["PROFILE"]
token = os.environ.get("PERF_BEARER_TOKEN", "").strip()

failed_services: list[str] = []
for svc in services:
    base_url = str(urls.get(svc) or "")
    env = dict(os.environ)
    if base_url:
        env["BASE_URL"] = base_url
    else:
        env.pop("BASE_URL", None)
    if token:
        env["PERF_BEARER_TOKEN"] = token
    else:
        env.pop("PERF_BEARER_TOKEN", None)
    print(
        f"Running: ./perf-tests/run.sh {svc} {profile} perf"
        f"{f' (BASE_URL={base_url})' if base_url else ''}"
    )
    if subprocess.run(["./perf-tests/run.sh", svc, profile, "perf"], env=env).returncode != 0:
        failed_services.append(svc)

summary_args = [
    "python3",
    "perf-tests/common/perf_helper.py",
    "summarize",
    "--reports-dir",
    "perf-tests/reports",
    "--title",
    f"Perf Render ({profile})",
    "--html",
    "perf-tests/reports/index.html",
    "--only",
    ",".join(services),
    "--gh-annotations",
]
step_summary = os.environ.get("GITHUB_STEP_SUMMARY", "").strip()
if step_summary:
    summary_args.extend(["--markdown", step_summary])
if subprocess.run(summary_args).returncode != 0:
    print("Warning: failed to generate perf summary", file=sys.stderr)

if failed_services:
    print(f"Perf suite failed for: {', '.join(failed_services)}", file=sys.stderr)
    raise SystemExit(1)
