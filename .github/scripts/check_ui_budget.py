#!/usr/bin/env python3
"""Checks the gzipped bundle budget for each selected UI service."""
from __future__ import annotations

import json
import os
import subprocess
import sys


def run(command: list[str], cwd: str | None = None) -> None:
    result = subprocess.run(command, cwd=cwd)
    if result.returncode != 0:
        raise SystemExit(result.returncode)


for service in json.loads(os.environ["UI_SERVICES"]):
    print(f"=== UI bundle budget: {service} ===", flush=True)
    run(["npm", "ci"], cwd=service)
    run(["npm", "run", "perf:budget"], cwd=service)
