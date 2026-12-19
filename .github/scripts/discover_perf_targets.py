#!/usr/bin/env python3
"""Resolves selected perf services and exposes matrices/booleans to perf-test.yml."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    raise SystemExit(1)


target = os.environ.get("TARGET_SERVICE", "").strip()
available = sorted(path.stem for path in Path("perf-tests/services").glob("*.js"))
if not available:
    fail("No perf scripts found under perf-tests/services")

selected = available if (not target or target == "all") else [target]
missing = [service for service in selected if service not in available]
if missing:
    fail(f"Perf script not found for: {', '.join(missing)}")

maven_mods = [service for service in selected if Path(service, "pom.xml").exists()]
ui_mods = [service for service in selected if Path(service, "package.json").exists()]


def as_bool(value: bool) -> str:
    return "true" if value else "false"


outputs = {
    "services": json.dumps(selected, separators=(",", ":")),
    "maven_modules": ",".join(maven_mods),
    "has_maven": as_bool(bool(maven_mods)),
    "has_ui": as_bool(bool(ui_mods)),
    "ui_services": json.dumps(ui_mods, separators=(",", ":")),
}
with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as handle:
    for key, value in outputs.items():
        handle.write(f"{key}={value}\n")
print(json.dumps(outputs, indent=2))
