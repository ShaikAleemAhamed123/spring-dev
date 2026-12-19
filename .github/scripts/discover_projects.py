#!/usr/bin/env python3
"""Resolves selected services for the Monorepo Pipeline and emits build matrices."""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

import yaml


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    raise SystemExit(1)


target = os.environ.get("TARGET_SERVICE", "").strip()
target_env = os.environ["TARGET_ENV"].strip()
values_dir = Path(f"render/values/{target_env}")
generated_blueprints_dir = Path(f"render/generated-blueprints/{target_env}")
if not (values_dir.is_dir() and generated_blueprints_dir.is_dir()):
    fail(f"Render environment not found: {target_env}")

deployable = sorted({path.stem for path in values_dir.glob("*.yaml")})
if not deployable:
    fail(f"No Render service values found for {target_env}")
missing_generated_blueprints = [
    service
    for service in deployable
    if not (generated_blueprints_dir / f"{service}.yaml").exists()
]
if missing_generated_blueprints:
    fail(
        f"Missing Render blueprint(s) for {target_env}: "
        f"{', '.join(missing_generated_blueprints)}"
    )


def load_blueprint(service: str) -> dict:
    with open(generated_blueprints_dir / f"{service}.yaml", encoding="utf-8") as handle:
        return yaml.safe_load(handle) or {}


generated_blueprint_names: dict[str, str] = {}
for service in deployable:
    config = load_blueprint(service)
    services = config.get("services") or []
    svc = services[0] if isinstance(services, list) and services else {}
    if isinstance(svc, dict) and svc.get("name"):
        generated_blueprint_names[svc["name"]] = service

run_all = not target or target in {"all", "."}
requested = deployable if run_all else [part for part in re.split(r"[,\s]+", target) if part]
selected = list(dict.fromkeys(
    service if service in deployable else generated_blueprint_names.get(service, service)
    for service in requested
))
missing = [service for service in selected if service not in deployable]
if missing:
    fail(
        f"Render service(s) not found for {target_env}: {', '.join(missing)} "
        f"(available: {', '.join(deployable)})"
    )
unknown_folders = [service for service in selected if not Path(service).is_dir()]
if unknown_folders:
    fail(f"Service folder not found: {', '.join(unknown_folders)}")

maven_modules: list[str] = []
if Path("pom.xml").exists():
    pom_xml = re.sub(r"<!--.*?-->", "", Path("pom.xml").read_text(encoding="utf-8"), flags=re.DOTALL)
    maven_modules = [match.strip() for match in re.findall(r"<module>([^<]+)</module>", pom_xml)]
standalone_poms = [str(path.parent) for path in Path(".").glob("*/pom.xml")]
all_maven = [
    directory
    for directory in dict.fromkeys(maven_modules + standalone_poms)
    if Path(directory, "pom.xml").exists()
]
all_node = sorted({str(path.parent) for path in Path(".").glob("*/package.json")})
selected_maven = all_maven if run_all else [d for d in selected if Path(d, "pom.xml").exists()]
selected_node = all_node if run_all else [d for d in selected if Path(d, "package.json").exists()]


def generated_blueprint_runtime(service: str) -> str | None:
    config = load_blueprint(service)
    services = config.get("services") or []
    svc = services[0] if isinstance(services, list) and services else {}
    return svc.get("runtime") if isinstance(svc, dict) else None


selected_docker = [
    directory
    for directory in selected
    if Path(directory, "Dockerfile").exists()
    and generated_blueprint_runtime(directory) in {"image", "docker"}
]
selected_static = [
    directory for directory in selected if generated_blueprint_runtime(directory) == "static"
]


def as_bool(value: bool) -> str:
    return "true" if value else "false"


outputs = {
    "maven_services": json.dumps(selected_maven, separators=(",", ":")),
    "has_maven": as_bool(bool(selected_maven)),
    "node_services": json.dumps(selected_node, separators=(",", ":")),
    "has_node": as_bool(bool(selected_node)),
    "docker_services": json.dumps(selected_docker, separators=(",", ":")),
    "has_docker": as_bool(bool(selected_docker)),
    "static_services": json.dumps(selected_static, separators=(",", ":")),
    "has_static": as_bool(bool(selected_static)),
}
with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as handle:
    for key, value in outputs.items():
        handle.write(f"{key}={value}\n")
print(json.dumps({**outputs, "selected_services": selected}, indent=2))
